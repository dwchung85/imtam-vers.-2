import { describe, expect, it } from "vitest";
import { canAccessHouseConversation, canStartHouseConversation, unreadIncomingIds, mergeChatMessage } from "./chatRules";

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

describe("메시지 읽음 규칙", () => {
  it("상대가 보낸 미확인 메시지만 읽음 처리한다", () => {
    expect(unreadIncomingIds([
      { id: "mine", senderId: "me", readAt: null },
      { id: "unread", senderId: "other", readAt: null },
      { id: "read", senderId: "other", readAt: "2026-12-24" },
    ], "me")).toEqual(["unread"]);
  });
  it("늦게 온 전송 결과가 읽음 상태를 되돌리지 않는다", () => {
    expect(mergeChatMessage([{ id: "1", readAt: "2026-12-24" }], { id: "1", readAt: null })).toEqual([{ id: "1", readAt: "2026-12-24" }]);
  });
});
