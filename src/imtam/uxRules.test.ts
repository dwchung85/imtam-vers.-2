import { describe, expect, it } from "vitest";
import { inMapArea, registrationError, type RegistrationValues } from "./uxRules";

describe("지도 영역", () => {
  const area = { north: 38, south: 37, east: 128, west: 126 };
  it("경계 포함 영역 안의 좌표만 표시한다", () => {
    expect(inMapArea({ lat: 37, lng: 128 }, area)).toBe(true);
    expect(inMapArea({ lat: 39, lng: 127 }, area)).toBe(false);
    expect(inMapArea({}, area)).toBe(false);
    expect(inMapArea({}, null)).toBe(true);
  });
  it("날짜 변경선을 넘는 영역도 처리한다", () => {
    expect(inMapArea({ lat: 0, lng: -179 }, { north: 10, south: -10, west: 170, east: -170 })).toBe(true);
    expect(inMapArea({ lat: 0, lng: 0 }, { north: 10, south: -10, west: 170, east: -170 })).toBe(false);
  });
});
describe("집 등록 단계 필수 검사", () => {
  const valid: RegistrationValues = { title: "집", description: "설명", location: "서울", pricePerVisit: 30000, maxGuests: 2, rooms: 3, bathrooms: 2, area: 24, availableDates: ["2026-12-23"], availableTimeSlots: ["10:00"], uploadedImages: ["photo"] };
  it("기본 정보가 없으면 다음으로 이동하지 않는다", () => {
    expect(registrationError(1, { ...valid, title: " " })).toBe("basic");
    expect(registrationError(1, { ...valid, area: 0 })).toBe("basic");
    expect(registrationError(1, valid)).toBeNull();
  });
  it("주소와 날짜·시간을 모두 요구한다", () => {
    expect(registrationError(2, { ...valid, location: "" })).toBe("location");
    expect(registrationError(2, { ...valid, availableDates: [] })).toBe("dates");
    expect(registrationError(2, { ...valid, availableTimeSlots: [] })).toBe("times");
    expect(registrationError(2, valid)).toBeNull();
  });
  it("사진과 설명을 요구하지만 거주 증빙은 요구하지 않는다", () => {
    expect(registrationError(3, { ...valid, description: "" })).toBe("description");
    expect(registrationError(3, { ...valid, uploadedImages: [] })).toBe("photos");
    expect(registrationError(3, valid)).toBeNull();
  });
});