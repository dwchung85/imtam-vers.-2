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

export function unreadIncomingIds(messages: { id: string; senderId: string; readAt: string | null }[], userId: string): string[] {
  return messages.filter((message) => message.senderId !== userId && !message.readAt).map((message) => message.id);
}

export function mergeChatMessage<T extends { id: string; readAt: string | null }>(messages: T[], incoming: T): T[] {
  const existing = messages.find((message) => message.id === incoming.id);
  return existing ? messages.map((message) => message.id === incoming.id ? { ...incoming, readAt: incoming.readAt ?? message.readAt } : message) : [...messages, incoming];
}
