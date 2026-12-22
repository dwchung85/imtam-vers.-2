// 결제 후 투어 진행 규칙 (도착 확인 · 완료 · 자동 완료 · 신고). 서버와 화면이 함께 쓰는 순수 규칙.

export const AUTO_COMPLETE_HOURS = 48;
export const REPORT_REASONS = ["not_as_described", "host_absent", "extra_payment", "safety", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportDecision = "refund" | "settle";

export type TourState = {
  status: string;
  paymentStatus: string;
  visitDate: string;
  visitTimeSlot: string;
};

const HOUR = 3_600_000;
const KST_OFFSET = 9 * HOUR;

// 한국 시간 기준 오늘 날짜 (YYYY-MM-DD)
export function kstDate(now: Date): string {
  return new Date(now.getTime() + KST_OFFSET).toISOString().slice(0, 10);
}

function dayStart(visitDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(visitDate);
  if (!m) return null;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(utc) || new Date(utc).toISOString().slice(0, 10) !== visitDate) return null;
  return utc - KST_OFFSET;
}

// 방문 시간대가 끝나는 시각. 시간대를 읽을 수 없으면 방문일 자정(다음 날 0시).
export function visitEnd(visitDate: string, visitTimeSlot: string): Date | null {
  const start = dayStart(visitDate);
  if (start === null) return null;
  const endOfDay = new Date(start + 24 * HOUR);
  const times = Array.from(visitTimeSlot.matchAll(/(오전|오후|저녁|밤)?\s*(\d{1,2}):(\d{2})/g));
  const last = times[times.length - 1];
  if (!last) return endOfDay;
  let meridiem: string | undefined;
  const minutesOf = (t: RegExpMatchArray): number | null => {
    if (t[1]) meridiem = t[1];
    let hour = Number(t[2]);
    const minute = Number(t[3]);
    if (hour > 24 || minute > 59) return null;
    if (meridiem && meridiem !== "오전" && hour < 12) hour += 12;
    return hour * 60 + minute;
  };
  let first: number | null = null;
  let end: number | null = null;
  times.forEach((t, i) => {
    const v = minutesOf(t);
    if (i === 0) first = v;
    if (i === times.length - 1) end = v;
  });
  if (end === null || (times.length > 1 && (first === null || end <= first))) return endOfDay;
  return new Date(start + end * 60_000);
}

// 방문자가 완료를 누르지 않았을 때 자동 완료되는 시각: 방문 종료 + 48시간
export function autoCompleteAt(visitDate: string, visitTimeSlot: string): Date | null {
  const end = visitEnd(visitDate, visitTimeSlot);
  return end ? new Date(end.getTime() + AUTO_COMPLETE_HOURS * HOUR) : null;
}

const isHeld = (b: TourState) => b.status === "confirmed" && b.paymentStatus === "paid";

// "도착했어요"는 수락·결제된 예약의 방문일 당일(한국 시간)에만 가능
export function canMarkArrival(b: TourState, now: Date): boolean {
  return isHeld(b) && b.visitDate === kstDate(now);
}

// 완료·신고는 방문일 당일부터, 신고가 접수되지 않은 수락된 예약만 가능
export function canCompleteOrReport(b: TourState, now: Date, hasOpenReport: boolean): boolean {
  if (b.status !== "confirmed" || hasOpenReport) return false;
  if (b.paymentStatus !== "paid" && b.paymentStatus !== "not_required") return false;
  return dayStart(b.visitDate) !== null && b.visitDate <= kstDate(now);
}

export function isAutoCompleteDue(b: TourState, now: Date, hasOpenReport: boolean): boolean {
  if (!isHeld(b) || hasOpenReport) return false;
  const due = autoCompleteAt(b.visitDate, b.visitTimeSlot);
  return due !== null && now.getTime() >= due.getTime();
}

export type RefundRoute = "toss" | "wallet" | "release" | "blocked" | "none";

// 취소·거절·신고 환불 시 돈을 돌려주는 경로
export function refundRoute(
  pay: { status: string; method: string | null; payment_key: string | null; payout_status: string } | null,
): RefundRoute {
  if (!pay) return "none";
  if (pay.status === "ready") return "release"; // 결제 전 주문은 해제만
  if (pay.status !== "paid") return "none";
  if (pay.payout_status === "pending" || pay.payout_status === "paid") return "blocked"; // 정산된 건은 환불 불가
  if (pay.method === "WALLET") return "wallet"; // 예전 임탐머니 결제분
  if (pay.payment_key) return "toss"; // 결제 수단으로 환불
  return "none";
}

// 관리자가 신고를 처리한 결과
export function reportOutcome(decision: ReportDecision) {
  return decision === "refund"
    ? ({ reportStatus: "refunded", bookingStatus: "cancelled", paymentStatus: "refunded", payoutStatus: "none" } as const)
    : ({ reportStatus: "settled", bookingStatus: "completed", paymentStatus: "paid", payoutStatus: "pending" } as const);
}
