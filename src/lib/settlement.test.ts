import { describe, expect, it } from "vitest";
import { computeSettlement, computeTourAmount } from "./settlement";

describe("tour settlement", () => {
  it("records 70% for the host and keeps 30% for IMTAM", () => {
    expect(computeSettlement(30000)).toEqual({ hostAmount: 21000, platformAmount: 9000 });
  });

  it("rounds the host share down to the won and gives the remainder to IMTAM", () => {
    expect(computeSettlement(30001)).toEqual({ hostAmount: 21000, platformAmount: 9001 });
    expect(computeSettlement(9999)).toEqual({ hostAmount: 6999, platformAmount: 3000 });
  });

  it("never splits more or less than the collected amount", () => {
    for (const amount of [1, 7, 333, 10001, 29999, 30001, 123457, 999999]) {
      const { hostAmount, platformAmount } = computeSettlement(amount);
      expect(hostAmount + platformAmount).toBe(amount);
    }
  });

  it("charges 100% of tour cost per visitor up front", () => {
    expect(computeTourAmount(30000, 3)).toBe(90000);
  });
});
