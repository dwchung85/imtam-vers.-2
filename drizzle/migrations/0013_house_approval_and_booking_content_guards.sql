CREATE OR REPLACE FUNCTION public.protect_house_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(auth.jwt() ->> 'role', '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.approval_status := 'pending';
    NEW.reject_reason := '';
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    RETURN NEW;
  END IF;

  IF NEW.approval_status IS DISTINCT FROM OLD.approval_status
     OR NEW.reject_reason IS DISTINCT FROM OLD.reject_reason
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.host_id IS DISTINCT FROM OLD.host_id THEN
    IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
      RAISE EXCEPTION '승인 상태와 집주인 정보는 관리자만 변경할 수 있습니다.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.protect_house_approval() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER protect_house_approval_trg
BEFORE INSERT OR UPDATE ON public.houses
FOR EACH ROW EXECUTE FUNCTION public.protect_house_approval();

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

  IF NEW.visit_date IS DISTINCT FROM OLD.visit_date
     OR NEW.visit_time_slot IS DISTINCT FROM OLD.visit_time_slot
     OR NEW.total_visitors IS DISTINCT FROM OLD.total_visitors
     OR NEW.total_price IS DISTINCT FROM OLD.total_price
     OR NEW.house_price_per_visit IS DISTINCT FROM OLD.house_price_per_visit
     OR NEW.house_title IS DISTINCT FROM OLD.house_title
     OR NEW.house_image IS DISTINCT FROM OLD.house_image
     OR NEW.guest_name IS DISTINCT FROM OLD.guest_name
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION '예약의 일정·인원·금액 정보는 변경할 수 없습니다.';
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