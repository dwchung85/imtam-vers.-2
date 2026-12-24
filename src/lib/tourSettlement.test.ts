import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// 모의 DB: 외부 요청과 실제 저장은 전혀 하지 않고 서버가 쓰는 조건·금액·실패 처리를 검사한다.
const mock = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const state = {
    booking: { status: "confirmed", payment_status: "paid", visit_date: "2026-01-10", visit_time_slot: "오후 02:00 ~ 04:00" } as Row,
    payment: { id: "p1", status: "paid", payout_status: "none", amount: 30000, guest_id: "g1", payment_key: "test-mock", method: "계좌이체" } as Row | null,
    report: null as Row | null,
    failTable: "",
    writes: [] as { table: string; data: Row }[],
  };
  const db = {
    from: (table: string) => {
      let write: Row | undefined;
      const filters: ((r: Row) => boolean)[] = [];
      const query: any = {
        select: () => query,
        update: (data: Row) => { write = data; return query; },
        eq: (key: string, value: unknown) => {
          if (!["id", "booking_id", "order_id"].includes(key)) filters.push((r) => r[key] === value);
          return query;
        },
        neq: (key: string, value: unknown) => { filters.push((r) => r[key] !== value); return query; },
        in: (key: string, values: unknown[]) => { filters.push((r) => values.includes(r[key])); return query; },
        maybeSingle: () => query,
        then: (resolve: (v: any) => unknown) => {
          const row = table === "payments" ? state.payment : table === "bookings" ? state.booking : state.report;
          if (write && state.failTable === table) return Promise.resolve(resolve({ data: null, error: { message: "mock write failed" } }));
          const matches = row && filters.every((f) => f(row));
          if (write) {
            if (matches) {
              state.writes.push({ table, data: write });
              Object.assign(row, write);
            }
            return Promise.resolve(resolve({ data: matches ? [{ id: "mock" }] : [], error: null }));
          }
          return Promise.resolve(resolve({ data: matches ? { ...row } : null, error: null }));
        },
      };
      return query;
    },
    rpc: vi.fn(async () => ({ error: null })),
  };
  return { state, db };
});
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mock.db }));
import { refundBooking, settleBooking } from "./tourSettlement.server";

beforeEach(() => {
  mock.state.booking = { status: "confirmed", payment_status: "paid", visit_date: "2026-01-10", visit_time_slot: "오후 02:00 ~ 04:00" };
  mock.state.payment = { id: "p1", status: "paid", payout_status: "none", amount: 30000, guest_id: "g1", payment_key: "test-mock", method: "계좌이체" };
  mock.state.report = null;
  mock.state.failTable = "";
  mock.state.writes = [];
  mock.db.rpc.mockClear();
  // 가짜 환경 값: 테스트 호출을 가로채고 토스에는 아무 요청도 보내지 않음.
  vi.stubEnv("TOSS_SECRET_KEY", "mock-only-not-a-real-key");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("완료 시 정산 대기 저장", () => {
  it("30,000원을 완료하면 21,000/9,000을 기록하고 지갑에 적립하거나 송금하지 않는다", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(settleBooking("b1", { auto: false })).resolves.toEqual({ completed: true, hostAmount: 21000 });
    expect(mock.state.payment).toMatchObject({ payout_status: "pending", host_payout_amount: 21000, platform_fee_amount: 9000 });
    expect(mock.state.booking).toMatchObject({ status: "completed", auto_completed: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mock.db.rpc).not.toHaveBeenCalled();
  });
  it("완료를 다시 요청해도 정산을 두 번 기록하지 않는다", async () => {
    await settleBooking("b1", { auto: false });
    await expect(settleBooking("b1", { auto: false })).resolves.toMatchObject({ completed: false });
    expect(mock.state.writes.filter((w) => w.table === "payments")).toHaveLength(1);
  });
  it("신고가 열려 있으면 수동·자동 완료 모두 저장하지 않는다", async () => {
    mock.state.report = { status: "open", id: "r1" };
    await expect(settleBooking("b1", { auto: false })).resolves.toMatchObject({ completed: false });
    await expect(settleBooking("b1", { auto: true })).resolves.toMatchObject({ completed: false });
    expect(mock.state.writes).toHaveLength(0);
  });
  it("기한 전 자동 완료는 처리하지 않고 48시간 경과 예약만 자동 완료로 기록한다", async () => {
    mock.state.booking["visit_date"] = "2099-01-01";
    await expect(settleBooking("b1", { auto: true })).resolves.toMatchObject({ completed: false });
    mock.state.booking["visit_date"] = "2026-01-10";
    await settleBooking("b1", { auto: true });
    expect(mock.state.booking["auto_completed"]).toBe(true);
  });
  it("관리자가 신고 정산을 선택하면 보류에서 정산 대기로 바꾼다", async () => {
    mock.state.payment!["payout_status"] = "on_hold";
    await settleBooking("b1", { auto: false, fromReport: true });
    expect(mock.state.payment).toMatchObject({ payout_status: "pending", host_payout_amount: 21000 });
  });
  it("예약 완료 저장 실패 시 성공하지 않고 정산 상태를 되돌린다", async () => {
    mock.state.failTable = "bookings";
    await expect(settleBooking("b1", { auto: false })).rejects.toThrow("투어 완료 처리에 실패");
    expect(mock.state.payment!["payout_status"]).toBe("none");
    expect(mock.state.booking["status"]).toBe("confirmed");
  });
});

describe("취소·거절·신고 환불 서버 처리", () => {
  const b = { id: "b1", payment_status: "paid" };
  it.each(["게스트 예약 취소", "호스트 예약 거절", "신고 확인 후 환불"])("%s: 전액 환불 후 취소 기록", async (reason) => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "CANCELED" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(refundBooking(b, reason)).resolves.toEqual({ refunded: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/payments\/test-mock\/cancel$/);
    expect(JSON.parse(options.body as string)).toEqual({ cancelReason: reason });
    expect(new Headers(options.headers).get("Idempotency-Key")).toBe("cancel-p1");
    expect(mock.state.booking).toMatchObject({ status: "cancelled", payment_status: "refunded" });
    expect(mock.state.payment).toMatchObject({ status: "refunded", payout_status: "none" });
  });
  it("토스 환불 실패를 성공으로 답하지 않고 정산을 막은 상태로 남겨 재시도할 수 있다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "mock declined" }), { status: 400 })));
    await expect(refundBooking(b, "게스트 예약 취소")).rejects.toThrow("토스페이먼츠 처리 실패");
    expect(mock.state.booking["status"]).toBe("confirmed");
    expect(mock.state.payment!["payout_status"]).toBe("refund_pending");
  });
  it("환불 뒤 예약 저장이 실패해도 재시도하면 두 번 환불하지 않고 상태만 복구한다", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 })); vi.stubGlobal("fetch", fetchMock);
    mock.state.failTable = "bookings";
    await expect(refundBooking(b, "게스트 예약 취소")).rejects.toThrow("예약 상태 변경에 실패");
    mock.state.failTable = "";
    await expect(refundBooking(b, "게스트 예약 취소")).resolves.toEqual({ refunded: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mock.state.booking["payment_status"]).toBe("refunded");
  });
  it("예전 지갑 결제는 기존 잔액으로 돌려주고 토스를 호출하지 않는다", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    mock.state.payment!["method"] = "WALLET";
    await refundBooking(b, "게스트 예약 취소");
    expect(mock.db.rpc).toHaveBeenCalledWith("wallet_apply", expect.objectContaining({ _delta: 30000, _type: "tour_refund" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
