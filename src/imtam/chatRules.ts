export interface HouseConversationParticipants {
  guestId: string;
  hostId: string;
}

export function canAccessHouseConversation(
  userId: string,
  conversation: HouseConversationParticipants,
): boolean {
  return Boolean(userId) && (userId === conversation.guestId || userId === conversation.hostId);
}

export function canStartHouseConversation(userId: string, hostId: string): boolean {
  return Boolean(userId) && Boolean(hostId) && userId !== hostId;
}
