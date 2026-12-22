ALTER TABLE public.bookings
  ADD COLUMN guest_arrived_at timestamptz,
  ADD COLUMN host_arrived_at timestamptz,
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN auto_completed boolean NOT NULL DEFAULT false;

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

CREATE OR REPLACE FUNCTION public.validate_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  h public.houses;
  booked int;
BEGIN
  -- 취소·완료로 끝내는 변경은 일정·정원 검사를 다시 하지 않는다 (환불·정산이 막히지 않도록)
  IF TG_OP = 'UPDATE'
     AND NEW.status IN ('cancelled', 'completed')
     AND NEW.visit_date = OLD.visit_date
     AND NEW.visit_time_slot = OLD.visit_time_slot
     AND NEW.total_visitors = OLD.total_visitors THEN
    RETURN NEW;
  END IF;

  SELECT * INTO h FROM public.houses WHERE id = NEW.house_id;
  IF h.id IS NULL THEN
    RAISE EXCEPTION '존재하지 않는 매물입니다.';
  END IF;

  IF h.approval_status <> 'approved' THEN
    RAISE EXCEPTION '관리자 승인이 완료되지 않은 매물은 예약할 수 없습니다.';
  END IF;

  IF jsonb_array_length(COALESCE(h.available_dates, '[]'::jsonb)) > 0
     AND NOT (h.available_dates ? NEW.visit_date) THEN
    RAISE EXCEPTION '선택한 날짜(%)는 호스트가 등록한 방문 가능 일정이 아닙니다.', NEW.visit_date;
  END IF;

  IF jsonb_array_length(COALESCE(h.available_time_slots, '[]'::jsonb)) > 0
     AND NOT (h.available_time_slots ? NEW.visit_time_slot) THEN
    RAISE EXCEPTION '선택한 시간대(%)는 호스트가 등록한 방문 가능 시간이 아닙니다.', NEW.visit_time_slot;
  END IF;

  IF NEW.total_visitors < 1 THEN
    RAISE EXCEPTION '동반 인수는 1명 이상이어야 합니다.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.house_id = NEW.house_id
      AND b.guest_id = NEW.guest_id
      AND b.visit_date = NEW.visit_date
      AND b.visit_time_slot = NEW.visit_time_slot
      AND b.status IN ('pending', 'confirmed')
      AND (b.payment_status <> 'unpaid' OR b.created_at > now() - interval '30 minutes')
      AND b.id <> NEW.id
  ) THEN
    RAISE EXCEPTION '이미 같은 날짜와 시간대에 신청한 예약이 있습니다.';
  END IF;

  SELECT COALESCE(SUM(b.total_visitors), 0) INTO booked
  FROM public.bookings b
  WHERE b.house_id = NEW.house_id
    AND b.visit_date = NEW.visit_date
    AND b.visit_time_slot = NEW.visit_time_slot
    AND b.status IN ('pending', 'confirmed')
    AND (b.payment_status <> 'unpaid' OR b.created_at > now() - interval '30 minutes')
    AND b.id <> NEW.id;

  IF booked + NEW.total_visitors > h.max_guests THEN
    RAISE EXCEPTION '해당 시간대는 정원(%명)이 마감되었습니다. 남은 자리: %명', h.max_guests, GREATEST(h.max_guests - booked, 0);
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TABLE public.booking_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL,
  reason text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  admin_note text NOT NULL DEFAULT '',
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_reports_reporter_id_idx ON public.booking_reports (reporter_id);
CREATE INDEX booking_reports_status_idx ON public.booking_reports (status, created_at DESC);

GRANT SELECT ON public.booking_reports TO authenticated;
GRANT ALL ON public.booking_reports TO service_role;
ALTER TABLE public.booking_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Reporters and admins can view reports"
  ON public.booking_reports FOR SELECT TO authenticated
  USING (
    reporter_id = (select auth.uid())
    OR (select public.has_role((select auth.uid()), 'admin'::app_role))
  );