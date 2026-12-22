import { describe, expect, it } from "vitest";
import {
  autoCompleteAt, canCompleteOrReport, canMarkArrival, isAutoCompleteDue, kstDate, refundRoute, reportOutcome, visitEnd,
} from "./tourFlow";

const held = { status: "confirmed", paymentStatus: "paid", visitDate: "2027-01-10", visitTimeSlot: "오후 02:00 ~ 04:00" };
const kst = (s: string) => new Date(`${s}+09:00`);

describe("도착했어요", () => {
  it("방문일 당일(한국 시간)에만 누를 수 있다", () => {
    expect(canMarkArrival(held, kst("2027-01-10T00:05:00"))).toBe(true);
    expect(canMarkArrival(held, kst("2027-01-10T23:55:00"))).toBe(true);
    expect(canMarkArrival(held, kst("2027-01-09T23:59:00"))).toBe(false);
    expect(canMarkArrival(held, kst("2027-01-11T00:01:00"))).toBe(false);
  });
  it("수락되고 결제된 예약만 가능하다", () => {
    expect(canMarkArrival({ ...held, status: "pending" }, kst("2027-01-10T12:00:00"))).toBe(false);
    expect(canMarkArrival({ ...held, paymentStatus: "unpaid" }, kst("2027-01-10T12:00:00"))).toBe(false);
  });
  it("한국 날짜는 UTC 기준 전날 저녁부터 시작한다", () => {
    expect(kstDate(new Date("2027-01-09T15:00:00Z"))).toBe("2027-01-10");
  });
});

describe("완료·신고", () => {
  it("방문일 당일부터 가능하고 방문 전에는 불가하다", () => {
    expect(canCompleteOrReport(held, kst("2027-01-09T20:00:00"), false)).toBe(false);
    expect(canCompleteOrReport(held, kst("2027-01-10T09:00:00"), false)).toBe(true);
    expect(canCompleteOrReport(held, kst("2027-01-12T09:00:00"), false)).toBe(true);
  });
  it("신고가 접수되어 있으면 완료할 수 없다", () => {
    expect(canCompleteOrReport(held, kst("2027-01-10T18:00:00"), true)).toBe(false);
  });
  it("수락되지 않았거나 이미 끝난 예약은 불가하다", () => {
    for (const status of ["pending", "cancelled", "completed"]) {
      expect(canCompleteOrReport({ ...held, status }, kst("2027-01-11T09:00:00"), false)).toBe(false);
    }
  });
});

describe("48시간 자동 완료", () => {
  it("방문 시간대가 끝난 시각부터 48시간 뒤에 완료된다", () => {
    expect(visitEnd("2027-01-10", "오후 02:00 ~ 04:00")).toEqual(kst("2027-01-10T16:00:00"));
    expect(visitEnd("2027-01-10", "오전 10:00 ~ 12:00")).toEqual(kst("2027-01-10T12:00:00"));
    expect(visitEnd("2027-01-10", "저녁 07:00 ~ 09:00")).toEqual(kst("2027-01-10T21:00:00"));
    expect(autoCompleteAt("2027-01-10", "오후 02:00 ~ 04:00")).toEqual(kst("2027-01-12T16:00:00"));
    expect(isAutoCompleteDue(held, kst("2027-01-12T15:59:00"), false)).toBe(false);
    expect(isAutoCompleteDue(held, kst("2027-01-12T16:00:00"), false)).toBe(true);
  });
  it("시간대를 읽을 수 없으면 방문일 자정부터 48시간 뒤에 완료된다", () => {
    expect(autoCompleteAt("2027-01-10", "주말 오후 자유 방문")).toEqual(kst("2027-01-13T00:00:00"));
    expect(autoCompleteAt("2027-01-10", "오후 04:00 ~ 02:00")).toEqual(kst("2027-01-13T00:00:00"));
  });
  it("날짜가 잘못된 예약은 자동 완료하지 않는다", () => {
    expect(autoCompleteAt("곧", "오후 02:00 ~ 04:00")).toBeNull();
    expect(isAutoCompleteDue({ ...held, visitDate: "2027-02-31" }, kst("2028-01-01T00:00:00"), false)).toBe(false);
  });
  it("신고가 열려 있거나 결제·수락되지 않은 예약은 자동 완료하지 않는다", () => {
    const late = kst("2027-02-01T00:00:00");
    expect(isAutoCompleteDue(held, late, true)).toBe(false);
    expect(isAutoCompleteDue({ ...held, status: "pending" }, late, false)).toBe(false);
    expect(isAutoCompleteDue({ ...held, status: "completed" }, late, false)).toBe(false);
    expect(isAutoCompleteDue({ ...held, paymentStatus: "refunded" }, late, false)).toBe(false);
  });
});

describe("환불 경로", () => {
  const paid = { status: "paid", method: "계좌이체", payment_key: "pk_1", payout_status: "none" };
  it("취소·거절은 결제 수단으로 전액 환불한다", () => {
    expect(refundRoute(paid)).toBe("toss");
  });
  it("신고로 정산이 보류된 결제도 환불할 수 있다", () => {
    expect(refundRoute({ ...paid, payout_status: "on_hold" })).toBe("toss");
  });
  it("예전 임탐머니 결제분은 임탐머니로 돌려준다", () => {
    expect(refundRoute({ ...paid, method: "WALLET", payment_key: null })).toBe("wallet");
  });
  it("결제 전 주문은 해제만 하고, 정산 대기로 넘어간 결제는 환불하지 않는다", () => {
    expect(refundRoute({ ...paid, status: "ready", payment_key: null })).toBe("release");
    expect(refundRoute({ ...paid, payout_status: "pending" })).toBe("blocked");
    expect(refundRoute({ ...paid, status: "refunded" })).toBe("none");
    expect(refundRoute(null)).toBe("none");
  });
});

describe("관리자 신고 처리", () => {
  it("환불로 처리하면 예약이 취소되고 정산은 기록되지 않는다", () => {
    expect(reportOutcome("refund")).toEqual({
      reportStatus: "refunded", bookingStatus: "cancelled", paymentStatus: "refunded", payoutStatus: "none",
    });
  });
  it("정산으로 처리하면 투어가 완료되고 정산 대기로 기록된다", () => {
    expect(reportOutcome("settle")).toEqual({
      reportStatus: "settled", bookingStatus: "completed", paymentStatus: "paid", payoutStatus: "pending",
    });
  });
});
