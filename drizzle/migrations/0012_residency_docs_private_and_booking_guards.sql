-- A. residency documents ----------------------------------------------------
CREATE TABLE public.house_residency_docs (
  house_id uuid PRIMARY KEY REFERENCES public.houses(id) ON DELETE CASCADE,
  doc_registration text NOT NULL DEFAULT '',
  doc_utility text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.house_residency_docs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.house_residency_docs TO authenticated;
GRANT ALL ON public.house_residency_docs TO service_role;

ALTER TABLE public.house_residency_docs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Hosts and admins can view residency documents"
ON public.house_residency_docs
FOR SELECT
TO authenticated
USING (
  house_id IN (
    SELECT h.id FROM public.houses h WHERE h.host_id = (SELECT auth.uid())
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

ALTER TABLE public.houses ALTER COLUMN residency_verified DROP EXPRESSION;

-- copy, verify, then blank the originals
INSERT INTO public.house_residency_docs (house_id, doc_registration, doc_utility)
SELECT h.id, h.residency_doc_registration, h.residency_doc_utility
FROM public.houses h
WHERE h.residency_doc_registration <> '' OR h.residency_doc_utility <> '';

DO $$
DECLARE
  missing integer;
BEGIN
  SELECT count(*) INTO missing
  FROM public.houses h
  WHERE (h.residency_doc_registration <> '' OR h.residency_doc_utility <> '')
    AND NOT EXISTS (
      SELECT 1 FROM public.house_residency_docs d
      WHERE d.house_id = h.id
        AND d.doc_registration = h.residency_doc_registration
        AND d.doc_utility = h.residency_doc_utility
    );
  IF missing > 0 THEN
    RAISE EXCEPTION 'residency document copy mismatch for % houses', missing;
  END IF;
END $$;

UPDATE public.houses h
SET residency_doc_registration = '', residency_doc_utility = ''
FROM public.house_residency_docs d
WHERE d.house_id = h.id
  AND d.doc_registration = h.residency_doc_registration
  AND d.doc_utility = h.residency_doc_utility;

-- residency_verified is always derived from the private table
CREATE FUNCTION public.set_house_residency_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.residency_verified := EXISTS (
    SELECT 1 FROM public.house_residency_docs d
    WHERE d.house_id = NEW.id AND d.doc_registration <> '' AND d.doc_utility <> ''
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_house_residency_verified() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_house_residency_verified_trg
BEFORE INSERT OR UPDATE ON public.houses
FOR EACH ROW
EXECUTE FUNCTION public.set_house_residency_verified();

CREATE FUNCTION public.move_house_residency_docs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(NEW.residency_doc_registration, '') = '' AND COALESCE(NEW.residency_doc_utility, '') = '' THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.house_residency_docs AS d (house_id, doc_registration, doc_utility, updated_at)
  VALUES (NEW.id, COALESCE(NEW.residency_doc_registration, ''), COALESCE(NEW.residency_doc_utility, ''), now())
  ON CONFLICT (house_id) DO UPDATE
    SET doc_registration = CASE WHEN EXCLUDED.doc_registration <> '' THEN EXCLUDED.doc_registration ELSE d.doc_registration END,
        doc_utility = CASE WHEN EXCLUDED.doc_utility <> '' THEN EXCLUDED.doc_utility ELSE d.doc_utility END,
        updated_at = now();

  UPDATE public.houses
  SET residency_doc_registration = '', residency_doc_utility = ''
  WHERE id = NEW.id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.move_house_residency_docs() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER move_house_residency_docs_trg
AFTER INSERT OR UPDATE OF residency_doc_registration, residency_doc_utility ON public.houses
FOR EACH ROW
WHEN (NEW.residency_doc_registration <> '' OR NEW.residency_doc_utility <> '')
EXECUTE FUNCTION public.move_house_residency_docs();

DO $$
DECLARE
  leftover integer;
  wrong integer;
BEGIN
  SELECT count(*) INTO leftover FROM public.houses
  WHERE residency_doc_registration <> '' OR residency_doc_utility <> '';
  IF leftover > 0 THEN
    RAISE EXCEPTION '% houses still hold residency documents', leftover;
  END IF;
  SELECT count(*) INTO wrong FROM public.houses h
  WHERE h.residency_verified IS DISTINCT FROM EXISTS (
    SELECT 1 FROM public.house_residency_docs d
    WHERE d.house_id = h.id AND d.doc_registration <> '' AND d.doc_utility <> ''
  );
  IF wrong > 0 THEN
    RAISE EXCEPTION 'residency_verified changed for % houses', wrong;
  END IF;
END $$;

-- B. booking guards ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_booking_payment()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  is_service boolean := coalesce(auth.jwt() ->> 'role', '') = 'service_role';
BEGIN
  IF is_service THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.payment_status := 'unpaid';
    NEW.status := 'pending';
    NEW.guest_arrived_at := NULL;
    NEW.host_arrived_at := NULL;
    NEW.completed_at := NULL;
    NEW.auto_completed := false;
    RETURN NEW;
  END IF;

  IF NEW.house_id IS DISTINCT FROM OLD.house_id
     OR NEW.guest_id IS DISTINCT FROM OLD.guest_id THEN
    RAISE EXCEPTION '예약의 집과 방문자는 변경할 수 없습니다.';
  END IF;

  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    RAISE EXCEPTION '결제 상태는 직접 변경할 수 없습니다.';
  END IF;

  IF NEW.guest_arrived_at IS DISTINCT FROM OLD.guest_arrived_at
     OR NEW.host_arrived_at IS DISTINCT FROM OLD.host_arrived_at
     OR NEW.completed_at IS DISTINCT FROM OLD.completed_at
     OR NEW.auto_completed IS DISTINCT FROM OLD.auto_completed THEN
    RAISE EXCEPTION '도착·완료 기록은 직접 변경할 수 없습니다.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status IN ('cancelled', 'completed') AND NEW.status IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION '취소되거나 완료된 예약은 되돌릴 수 없습니다.';
    END IF;
    IF NEW.status = 'confirmed' AND NOT EXISTS (
      SELECT 1 FROM public.houses h
      WHERE h.id = NEW.house_id AND h.host_id = auth.uid()
    ) THEN
      RAISE EXCEPTION '예약 확정은 호스트만 할 수 있습니다.';
    END IF;
    IF NEW.payment_status = 'unpaid' AND NEW.status IN ('confirmed', 'completed') THEN
      RAISE EXCEPTION '결제가 완료되지 않은 예약입니다.';
    END IF;
    IF NEW.payment_status = 'paid' AND NEW.status IN ('cancelled', 'completed') THEN
      RAISE EXCEPTION '결제된 예약의 취소·완료는 결제 처리와 함께 진행되어야 합니다.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;