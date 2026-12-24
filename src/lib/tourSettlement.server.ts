// 결제된 투어의 환불·완료·자동 완료를 실제로 기록하는 서버 전용 도우미.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { computeSettlement } from "./settlement";
import { isAutoCompleteDue, kstDate, refundRoute } from "./tourFlow";

const TOSS_API = "https://api.tosspayments.com/v1";

export function tossAuthHeader(): string {
  const key = process.env["TOSS_SECRET_KEY"];
  if (!key) throw new Error("결제 설정이 완료되지 않았습니다. (시크릿 키 없음)");
  return `Basic ${btoa(`${key}:`)}`;
}

export async function tossPost(path: string, body: unknown, idempotencyKey?: string) {
  const headers: Record<string, string> = {
    Authorization: tossAuthHeader(),
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`${TOSS_API}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    console.error(`Toss request failed [${res.status}]: ${text}`);
    const msg = typeof json["message"] === "string" ? json["message"] : text;
    throw new Error(`토스페이먼츠 처리 실패: ${msg}`);
  }
  return json;
}

// 투어 완료: 집주인 몫을 "정산 대기"로만 기록한다 (실제 송금 없음).
// fromReport: 신고로 보류된 결제를 관리자가 정산으로 처리하는 경우.
export async function settleBooking(
  bookingId: string,
  opts: { auto: boolean; fromReport?: boolean },
): Promise<{ completed: boolean; hostAmount: number | null }> {
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const { data: pay, error: pErr } = await db
    .from("payments")
    .select("id, amount, status, payout_status")
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (pErr) throw new Error("결제 기록을 확인하지 못했습니다.");
  if (pay && pay.status !== "paid") throw new Error("결제가 완료되지 않은 예약입니다.");

  const { data: booking, error: bookingError } = await db.from("bookings")
    .select("status, payment_status, visit_date, visit_time_slot").eq("id", bookingId).maybeSingle();
  if (bookingError || !booking) throw new Error("예약 상태를 확인하지 못했습니다.");
  if (booking.status !== "confirmed") return { completed: false, hostAmount: null };
  if (!pay && booking.payment_status !== "not_required") throw new Error("결제 기록이 없는 예약입니다.");
  if (!opts.fromReport) {
    const { data: report, error } = await db.from("booking_reports").select("id")
      .eq("booking_id", bookingId).eq("status", "open").maybeSingle();
    if (error) throw new Error("신고 상태를 확인하지 못했습니다.");
    if (report) return { completed: false, hostAmount: null };
    if (opts.auto && !isAutoCompleteDue({ status: booking.status, paymentStatus: booking.payment_status,
      visitDate: booking.visit_date, visitTimeSlot: booking.visit_time_slot }, new Date(), false)) {
      return { completed: false, hostAmount: null };
    }
  }

  const expected = opts.fromReport ? "on_hold" : "none";
  let hostAmount: number | null = null;
  if (pay) {
    const split = computeSettlement(pay.amount);
    const { data: claimed, error: cErr } = await db
      .from("payments")
      .update({
        host_payout_amount: split.hostAmount,
        platform_fee_amount: split.platformAmount,
        payout_status: "pending",
        payout_requested_at: now,
        updated_at: now,
      })
      .eq("id", pay.id)
      .eq("status", "paid")
      .eq("payout_status", expected)
      .select("id");
    if (cErr) throw new Error("정산 기록에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    if (!claimed || claimed.length === 0) return { completed: false, hostAmount: null }; // 이미 처리됐거나 보류 중
    hostAmount = split.hostAmount;
  }

  const { data: done, error: bErr } = await db
    .from("bookings")
    .update({ status: "completed", completed_at: now, auto_completed: opts.auto })
    .eq("id", bookingId)
    .eq("status", "confirmed")
    .select("id");
  if (bErr || !done || done.length === 0) {
    if (bErr) console.error("settleBooking booking update failed", bErr);
    if (pay) {
      await db
        .from("payments")
        .update({ host_payout_amount: null, platform_fee_amount: null, payout_status: expected, payout_requested_at: null })
        .eq("id", pay.id);
    }
    throw new Error("투어 완료 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.");
  }
  return { completed: true, hostAmount };
}

// 취소·거절·신고 환불: 결제된 경우 전액을 결제 수단으로 돌려주고 예약을 취소한다.
export async function refundBooking(
  booking: { id: string; payment_status: string },
  reason: string,
): Promise<{ refunded: boolean }> {
  const db = supabaseAdmin;
  const now = new Date().toISOString();
  const { data: pay, error: pErr } = await db.from("payments").select("*").eq("booking_id", booking.id).maybeSingle();
  if (pErr) throw new Error("결제 기록을 확인하지 못했습니다.");

  const route = refundRoute(pay);
  if (route === "blocked") throw new Error("이미 정산 대기로 넘어간 투어는 환불할 수 없습니다.");
  let refunded = pay?.status === "refunded";
  if (pay && (route === "toss" || route === "wallet")) {
    // 정산·신고와 동시에 처리되지 않도록 환불 진행 상태를 먼저 선점한다.
    // 외부 환불 성공 뒤 저장이 실패해도 이 상태에서 같은 멱등 키로 재시도 가능하다.
    const { data: locked, error: lockError } = await db.from("payments")
      .update({ payout_status: "refund_pending", updated_at: now })
      .eq("id", pay.id).eq("status", "paid").in("payout_status", ["none", "on_hold", "refund_pending"]).select("id");
    if (lockError || !locked?.length) throw new Error("환불할 수 없는 결제 상태입니다.");
    if (route === "wallet") {
      const { error } = await db.rpc("wallet_apply", {
        _user_id: pay.guest_id, _delta: pay.amount, _type: "tour_refund", _booking_id: booking.id, _ref: booking.id,
      });
      if (error) throw new Error("환불 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } else {
      await tossPost(`/payments/${encodeURIComponent(pay.payment_key ?? "")}/cancel`, { cancelReason: reason }, `cancel-${pay.id}`);
    }
    const { error } = await db
      .from("payments")
      .update({ status: "refunded", refunded_at: now, cancel_reason: reason, payout_status: "none", updated_at: now })
      .eq("id", pay.id);
    if (error) {
      console.error("refund recorded at provider but payment row update failed", pay.id, error);
      throw new Error("환불은 접수되었지만 기록에 실패했습니다. 다시 시도해 주세요.");
    }
    refunded = true;
  } else if (pay && route === "release") {
    const { error } = await db.from("payments").update({ status: "failed", updated_at: now }).eq("id", pay.id).eq("status", "ready");
    if (error) throw new Error("미결제 주문을 정리하지 못했습니다.");
  }

  if (pay?.status === "paid" && route === "none") throw new Error("환불 결제 정보를 확인하지 못했습니다.");
  const { error: bErr } = await db
    .from("bookings")
    .update({ status: "cancelled", payment_status: refunded ? "refunded" : booking.payment_status })
    .eq("id", booking.id);
  if (bErr) {
    console.error("booking cancel update failed", booking.id, bErr);
    throw new Error(refunded ? "환불은 완료되었지만 예약 상태 변경에 실패했습니다. 다시 시도해 주세요." : "예약 취소에 실패했습니다.");
  }
  return { refunded };
}

// 자동 완료 대상: 수락·결제된 예약 중 방문 종료 후 48시간이 지났고 열린 신고가 없는 건.
export async function findDueBookingIds(limit = 25): Promise<string[]> {
  const db = supabaseAdmin;
  const now = new Date();
  const { data: rows, error } = await db
    .from("bookings")
    .select("id, status, payment_status, visit_date, visit_time_slot")
    .eq("status", "confirmed")
    .eq("payment_status", "paid")
    .lte("visit_date", kstDate(now))
    .order("visit_date", { ascending: true })
    .limit(200);
  if (error) throw new Error(`자동 완료 대상 조회 실패: ${error.message}`);
  if (!rows || rows.length === 0) return [];
  const { data: reports, error: rErr } = await db
    .from("booking_reports")
    .select("booking_id")
    .eq("status", "open")
    .in("booking_id", rows.map((r) => r.id));
  if (rErr) throw new Error(`신고 조회 실패: ${rErr.message}`);
  const reported = new Set((reports ?? []).map((r) => r.booking_id));
  return rows
    .filter((r) =>
      isAutoCompleteDue(
        { status: r.status, paymentStatus: r.payment_status, visitDate: r.visit_date, visitTimeSlot: r.visit_time_slot },
        now,
        reported.has(r.id),
      ),
    )
    .slice(0, limit)
    .map((r) => r.id);
}
