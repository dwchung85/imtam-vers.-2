import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computeTourAmount } from "./settlement";
import { REPORT_REASONS, canCompleteOrReport, canMarkArrival, reportOutcome } from "./tourFlow";
import { refundBooking, settleBooking, tossPost } from "./tourSettlement.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// 1) 예약 생성 + 결제 대기 주문 생성
export const createTourPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { houseId: string; visitDate: string; visitTimeSlot: string; totalVisitors: number }) => {
      if (!input?.houseId || !input.visitDate || !input.visitTimeSlot) throw new Error("예약 정보가 올바르지 않습니다.");
      const n = Number(input.totalVisitors);
      if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error("방문자 수가 올바르지 않습니다.");
      return { ...input, totalVisitors: n };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const clientKey = process.env["TOSS_CLIENT_KEY"];
    if (!clientKey || !process.env["TOSS_SECRET_KEY"]) throw new Error("결제 설정이 완료되지 않았습니다.");

    const { data: house, error: hErr } = await supabase
      .from("houses")
      .select("id, title, image_url, price_per_visit, host_id, approval_status")
      .eq("id", data.houseId)
      .maybeSingle();
    if (hErr || !house) throw new Error("매물을 찾을 수 없습니다.");

    const { data: profile } = await supabase.from("profiles").select("name").eq("id", userId).maybeSingle();
    const amount = computeTourAmount(house.price_per_visit, data.totalVisitors);
    if (amount <= 0) throw new Error("투어 비용이 올바르지 않습니다.");

    const { data: booking, error: bErr } = await supabase
      .from("bookings")
      .insert({
        house_id: house.id,
        house_title: house.title,
        house_image: house.image_url,
        house_price_per_visit: house.price_per_visit,
        guest_id: userId,
        guest_name: profile?.name ?? "",
        visit_date: data.visitDate,
        visit_time_slot: data.visitTimeSlot,
        total_visitors: data.totalVisitors,
        total_price: amount,
        status: "pending",
      })
      .select("id")
      .single();
    if (bErr || !booking) throw new Error(bErr?.message || "예약 생성에 실패했습니다.");

    const orderId = `IMTAM-${booking.id}`;
    const db = await admin();
    const { error: pErr } = await db.from("payments").insert({
      booking_id: booking.id,
      guest_id: userId,
      host_id: house.host_id,
      order_id: orderId,
      amount,
      status: "ready",
    });
    if (pErr) {
      await db.from("bookings").update({ status: "cancelled", payment_status: "failed" }).eq("id", booking.id);
      throw new Error("결제 주문 생성에 실패했습니다.");
    }

    return {
      bookingId: booking.id,
      orderId,
      amount,
      orderName: `${house.title} 투어`.slice(0, 100),
      customerKey: userId,
      customerName: profile?.name ?? undefined,
      clientKey,
    };
  });

// 2) 결제창 인증 후 최종 승인 (IMTAM 계좌로 100% 입금)
export const confirmTourPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentKey: string; orderId: string; amount: number }) => {
    if (!input?.paymentKey || !input.orderId) throw new Error("결제 정보가 올바르지 않습니다.");
    return { ...input, amount: Number(input.amount) };
  })
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: pay } = await db.from("payments").select("*").eq("order_id", data.orderId).maybeSingle();
    if (!pay || pay.guest_id !== context.userId) throw new Error("결제 내역을 찾을 수 없습니다.");
    if (pay.amount !== data.amount) throw new Error("결제 금액이 주문 금액과 일치하지 않습니다.");
    if (pay.status !== "paid") {
      if (pay.status !== "ready") throw new Error("이미 처리되었거나 취소된 결제입니다.");
      const result = await tossPost(
        "/payments/confirm",
        { paymentKey: data.paymentKey, orderId: data.orderId, amount: pay.amount },
        `confirm-${data.orderId}`,
      );
      const now = new Date().toISOString();
      const { error: pErr } = await db
        .from("payments")
        .update({
          status: "paid",
          payment_key: data.paymentKey,
          method: typeof result["method"] === "string" ? result["method"] : "계좌이체",
          approved_at: typeof result["approvedAt"] === "string" ? result["approvedAt"] : now,
          updated_at: now,
        })
        .eq("id", pay.id);
      if (pErr) throw new Error("결제 승인은 되었지만 기록하지 못했습니다. 다시 확인해 주세요.");
    }
    // 승인 뒤 예약 저장이 실패했다면 같은 주문 재확인 시 복구한다. 금액은 다시 청구하지 않는다.
    const { data: rows, error: bErr } = await db.from("bookings")
      .update({ payment_status: "paid" }).eq("id", pay.booking_id)
      .neq("status", "cancelled").select("id");
    if (bErr || !rows?.length) throw new Error("결제 승인 후 예약 상태를 기록하지 못했습니다. 다시 확인해 주세요.");
    return { ok: true, amount: pay.amount };
  });

// 3) 결제창에서 취소·실패한 경우 예약 해제
export const failTourPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { orderId: string; reason?: string }) => {
    if (!input?.orderId) throw new Error("주문번호가 없습니다.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: pay } = await db.from("payments").select("*").eq("order_id", data.orderId).maybeSingle();
    if (!pay || pay.guest_id !== context.userId) return { ok: false };
    if (pay.status !== "ready") return { ok: true };
    const now = new Date().toISOString();
    const { data: failed, error: pErr } = await db
      .from("payments")
      .update({ status: "failed", cancel_reason: (data.reason ?? "").slice(0, 200), updated_at: now })
      .eq("id", pay.id).eq("status", "ready").select("id");
    if (pErr) throw new Error("미결제 주문을 정리하지 못했습니다.");
    if (!failed?.length) return { ok: true };
    const { error: bErr } = await db.from("bookings").update({ status: "cancelled", payment_status: "failed" }).eq("id", pay.booking_id);
    if (bErr) throw new Error("예약 상태를 정리하지 못했습니다.");
    return { ok: true };
  });

type CallerContext = { supabase: any; userId: string };

async function loadBookingForCaller(context: CallerContext, bookingId: string) {
  // RLS: 게스트 본인 또는 해당 매물 호스트만 조회 가능
  const { data: booking } = await context.supabase
    .from("bookings")
    .select("id, guest_id, house_id, status, payment_status, visit_date, visit_time_slot, guest_arrived_at, host_arrived_at")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking) throw new Error("예약을 찾을 수 없습니다.");
  const { data: house } = await context.supabase.from("houses").select("host_id").eq("id", booking.house_id).maybeSingle();
  const isHost = house?.host_id === context.userId;
  const isGuest = booking.guest_id === context.userId;
  const state = {
    status: booking.status as string,
    paymentStatus: booking.payment_status as string,
    visitDate: booking.visit_date as string,
    visitTimeSlot: booking.visit_time_slot as string,
  };
  return { booking, isHost, isGuest, state };
}

async function hasOpenReport(bookingId: string): Promise<boolean> {
  const db = await admin();
  const { data, error } = await db.from("booking_reports").select("id").eq("booking_id", bookingId).eq("status", "open").maybeSingle();
  if (error) throw new Error("신고 상태를 확인하지 못했습니다. 다시 시도해 주세요.");
  return Boolean(data);
}

async function requireAdmin(context: CallerContext) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("관리자만 처리할 수 있습니다.");
}

const bookingIdInput = (input: unknown) => z.object({ bookingId: z.string().uuid() }).parse(input);

// 4) 취소·거절 → 결제된 경우 결제 수단으로 100% 자동 환불
export const cancelTourBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(bookingIdInput)
  .handler(async ({ data, context }) => {
    const { booking, isHost, isGuest } = await loadBookingForCaller(context, data.bookingId);
    if (!isHost && !isGuest) throw new Error("권한이 없습니다.");
    if (booking.status === "cancelled") return { ok: true, refunded: false };
    if (booking.status === "completed") throw new Error("완료된 투어는 취소할 수 없습니다.");
    if (await hasOpenReport(booking.id)) throw new Error("신고가 접수된 예약은 관리자 확인 후 처리됩니다.");
    const { refunded } = await refundBooking(booking, isHost ? "호스트 예약 거절" : "게스트 예약 취소");
    return { ok: true, refunded };
  });

// 5) 방문일에 방문자·집주인이 각각 "도착했어요" (분쟁 근거용, 한 번만 기록)
export const markTourArrival = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(bookingIdInput)
  .handler(async ({ data, context }) => {
    const { booking, isHost, isGuest, state } = await loadBookingForCaller(context, data.bookingId);
    if (!isHost && !isGuest) throw new Error("권한이 없습니다.");
    if (!canMarkArrival(state, new Date())) throw new Error("도착 확인은 수락된 예약의 방문일 당일에만 할 수 있습니다.");
    const column = isGuest ? "guest_arrived_at" : "host_arrived_at";
    if (booking[column]) return { ok: true, role: isGuest ? "guest" : "host", arrivedAt: booking[column] as string };
    const arrivedAt = new Date().toISOString();
    const db = await admin();
    const { data: rows, error } = await db
      .from("bookings")
      .update(isGuest ? { guest_arrived_at: arrivedAt } : { host_arrived_at: arrivedAt })
      .eq("id", booking.id)
      .is(column, null)
      .select("id");
    if (error || !rows || rows.length === 0) throw new Error("도착 확인을 저장하지 못했습니다. 다시 시도해 주세요.");
    return { ok: true, role: isGuest ? ("guest" as const) : ("host" as const), arrivedAt };
  });

// 6) 방문자가 "완료" → 집주인 몫을 정산 대기로 기록 (실제 송금 없음)
export const completeTourBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(bookingIdInput)
  .handler(async ({ data, context }) => {
    const { booking, isGuest, state } = await loadBookingForCaller(context, data.bookingId);
    if (!isGuest) throw new Error("방문자만 투어를 완료할 수 있습니다.");
    if (!canCompleteOrReport(state, new Date(), await hasOpenReport(booking.id))) {
      throw new Error("수락된 예약의 방문일 이후에만 완료할 수 있습니다.");
    }
    const r = await settleBooking(booking.id, { auto: false });
    if (!r.completed) throw new Error("이미 처리된 예약입니다.");
    return { ok: true };
  });

// 7) 방문자가 완료 대신 "신고" → 정산을 멈추고 관리자 확인을 기다린다
export const reportTourBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        bookingId: z.string().uuid(),
        reason: z.enum(REPORT_REASONS),
        description: z.string().trim().min(1, "신고 내용을 입력해 주세요.").max(1000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { booking, isGuest, state } = await loadBookingForCaller(context, data.bookingId);
    if (!isGuest) throw new Error("방문자만 신고할 수 있습니다.");
    const db = await admin();
    const { data: existing } = await db.from("booking_reports").select("id").eq("booking_id", booking.id).maybeSingle();
    if (existing) throw new Error("이미 신고가 접수된 예약입니다.");
    if (!canCompleteOrReport(state, new Date(), false)) throw new Error("수락된 예약의 방문일 이후에만 신고할 수 있습니다.");

    const { data: report, error } = await db
      .from("booking_reports")
      .insert({ booking_id: booking.id, reporter_id: context.userId, reason: data.reason, description: data.description })
      .select("id")
      .single();
    if (error || !report) throw new Error("신고를 접수하지 못했습니다. 다시 시도해 주세요.");

    if (booking.payment_status === "paid") {
      const { data: held, error: hErr } = await db
        .from("payments")
        .update({ payout_status: "on_hold", updated_at: new Date().toISOString() })
        .eq("booking_id", booking.id)
        .eq("status", "paid")
        .eq("payout_status", "none")
        .select("id");
      if (hErr || !held || held.length === 0) {
        await db.from("booking_reports").delete().eq("id", report.id);
        throw new Error("이미 완료 처리된 예약이라 신고할 수 없습니다.");
      }
    }
    return { ok: true };
  });

// 8) 관리자: 신고 목록
export const listTourReports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const db = await admin();
    const { data: reports, error } = await db
      .from("booking_reports")
      .select("id, booking_id, reason, description, status, admin_note, created_at, resolved_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("신고 목록을 불러오지 못했습니다.");
    const ids = (reports ?? []).map((r) => r.booking_id);
    if (ids.length === 0) return [];
    const { data: bookings } = await db
      .from("bookings")
      .select("id, house_title, guest_name, visit_date, visit_time_slot, total_price, guest_arrived_at, host_arrived_at")
      .in("id", ids);
    const byId = new Map((bookings ?? []).map((b) => [b.id, b]));
    return (reports ?? []).map((r) => {
      const b = byId.get(r.booking_id);
      return {
        id: r.id,
        bookingId: r.booking_id,
        reason: r.reason,
        description: r.description,
        status: r.status,
        adminNote: r.admin_note,
        createdAt: r.created_at,
        resolvedAt: r.resolved_at,
        houseTitle: b?.house_title ?? "",
        guestName: b?.guest_name ?? "",
        visitDate: b?.visit_date ?? "",
        visitTimeSlot: b?.visit_time_slot ?? "",
        totalPrice: b?.total_price ?? 0,
        guestArrivedAt: b?.guest_arrived_at ?? null,
        hostArrivedAt: b?.host_arrived_at ?? null,
      };
    });
  });

// 9) 관리자: 신고를 전액 환불 또는 정산 진행 중 하나로 처리
export const resolveTourReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ reportId: z.string().uuid(), decision: z.enum(["refund", "settle"]), note: z.string().trim().max(500).default("") })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const db = await admin();
    const outcome = reportOutcome(data.decision);
    // 먼저 신고를 선점해 두 번 처리되지 않게 한다
    const { data: claimed, error } = await db
      .from("booking_reports")
      .update({ status: outcome.reportStatus, admin_note: data.note, resolved_by: context.userId, resolved_at: new Date().toISOString() })
      .eq("id", data.reportId)
      .eq("status", "open")
      .select("booking_id");
    const bookingId = claimed?.[0]?.booking_id;
    if (error || !bookingId) throw new Error("이미 처리되었거나 찾을 수 없는 신고입니다.");
    try {
      if (data.decision === "refund") {
        const { data: booking } = await db.from("bookings").select("id, payment_status").eq("id", bookingId).maybeSingle();
        if (!booking) throw new Error("예약을 찾을 수 없습니다.");
        await refundBooking(booking, "신고 확인 후 환불");
      } else {
        const r = await settleBooking(bookingId, { auto: false, fromReport: true });
        if (!r.completed) throw new Error("정산할 수 없는 결제 상태입니다.");
      }
    } catch (e) {
      await db
        .from("booking_reports")
        .update({ status: "open", admin_note: "", resolved_by: null, resolved_at: null })
        .eq("id", data.reportId);
      throw e;
    }
    return { ok: true, status: outcome.reportStatus };
  });

// 10) 집주인: 내 집 예약의 정산 대기·보류 금액
export const getHostSettlements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("payments")
      .select("booking_id, payout_status, host_payout_amount")
      .eq("host_id", context.userId)
      .in("payout_status", ["pending", "on_hold", "paid"]);
    if (error) throw new Error("정산 내역을 불러오지 못했습니다.");
    return (data ?? []).map((p) => ({
      bookingId: p.booking_id,
      payoutStatus: p.payout_status,
      hostAmount: p.host_payout_amount ?? 0,
    }));
  });
