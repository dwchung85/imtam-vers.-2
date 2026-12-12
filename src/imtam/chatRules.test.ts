import { describe, expect, it } from "vitest";
import { canAccessHouseConversation, canStartHouseConversation } from "./chatRules";

describe("집별 대화 참여 권한", () => {
  it("게스트와 호스트만 대화에 참여할 수 있다", () => {
    const conversation = { guestId: "guest-1", hostId: "host-1" };

    expect(canAccessHouseConversation("guest-1", conversation)).toBe(true);
    expect(canAccessHouseConversation("host-1", conversation)).toBe(true);
    expect(canAccessHouseConversation("other-user", conversation)).toBe(false);
    expect(canAccessHouseConversation("", conversation)).toBe(false);
  });

  it("호스트는 자신의 집에 게스트 대화를 만들 수 없다", () => {
    expect(canStartHouseConversation("guest-1", "host-1")).toBe(true);
    expect(canStartHouseConversation("host-1", "host-1")).toBe(false);
    expect(canStartHouseConversation("", "host-1")).toBe(false);
  });
});
