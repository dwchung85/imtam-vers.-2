CREATE TABLE public.house_private_details (
  house_id uuid PRIMARY KEY REFERENCES public.houses(id) ON DELETE CASCADE,
  location_detail text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.house_private_details FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.house_private_details TO authenticated;
GRANT ALL ON public.house_private_details TO service_role;

ALTER TABLE public.house_private_details ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Hosts, admins and confirmed visitors can view private details"
ON public.house_private_details
FOR SELECT
TO authenticated
USING (
  house_id IN (
    SELECT h.id FROM public.houses h WHERE h.host_id = (SELECT auth.uid())
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR house_id IN (
    SELECT b.house_id
    FROM public.bookings b
    WHERE b.guest_id = (SELECT auth.uid())
      AND b.status = 'confirmed'
      AND b.payment_status NOT IN ('unpaid', 'failed', 'refunded')
  )
);

CREATE FUNCTION public.move_house_location_detail()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.location_detail IS NULL OR NEW.location_detail = '' THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.house_private_details (house_id, location_detail, updated_at)
  VALUES (NEW.id, NEW.location_detail, now())
  ON CONFLICT (house_id) DO UPDATE
    SET location_detail = EXCLUDED.location_detail, updated_at = now();

  UPDATE public.houses SET location_detail = '' WHERE id = NEW.id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.move_house_location_detail() FROM PUBLIC, anon, authenticated;

INSERT INTO public.house_private_details (house_id, location_detail)
SELECT h.id, h.location_detail
FROM public.houses h
WHERE h.location_detail <> '';

DO $$
DECLARE
  missing integer;
BEGIN
  SELECT count(*) INTO missing
  FROM public.houses h
  WHERE h.location_detail <> ''
    AND NOT EXISTS (
      SELECT 1 FROM public.house_private_details p
      WHERE p.house_id = h.id AND p.location_detail = h.location_detail
    );
  IF missing > 0 THEN
    RAISE EXCEPTION 'location_detail copy mismatch for % houses', missing;
  END IF;
END $$;

UPDATE public.houses h
SET location_detail = ''
FROM public.house_private_details p
WHERE p.house_id = h.id
  AND p.location_detail = h.location_detail
  AND h.location_detail <> '';

CREATE TRIGGER move_house_location_detail_trg
AFTER INSERT OR UPDATE OF location_detail ON public.houses
FOR EACH ROW
WHEN (NEW.location_detail <> '')
EXECUTE FUNCTION public.move_house_location_detail();