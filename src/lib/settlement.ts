// 투어 완료 시 정산 비율(%): 집주인 몫. 나머지는 IMTAM 몫.
export const HOST_PAYOUT_PERCENT = 70;

// 집주인 몫은 원 단위에서 내림, IMTAM 몫은 나머지 → 두 금액의 합은 항상 결제액과 같다.
export function computeSettlement(amount: number): { hostAmount: number; platformAmount: number } {
  const hostAmount = Math.floor((amount * HOST_PAYOUT_PERCENT) / 100);
  return { hostAmount, platformAmount: amount - hostAmount };
}

// 결제 금액은 항상 서버가 매물 가격 × 인원으로 계산 (클라이언트 값 신뢰 안 함)
export function computeTourAmount(pricePerVisit: number, visitors: number): number {
  return pricePerVisit * visitors;
}
