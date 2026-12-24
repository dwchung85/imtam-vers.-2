import { supabase } from "@/integrations/supabase/client";
import { canAccessHouseConversation, canStartHouseConversation } from "./chatRules";
import { T } from "./strings";
import type { House, UserProfile } from "./types";

export interface HouseConversation {
  id: string;
  houseId: string;
  guestId: string;
  guestName: string;
  hostId: string;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface ChatPerson { id: string; name: string; avatar: string }

export interface HouseMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

type ConversationRow = {
  id: string;
  house_id: string;
  guest_id: string;
  guest_name: string;
  host_id: string;
  last_message_at: string | null;
  created_at: string;
};

export type HouseMessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at?: string | null;
};

function conversationFromRow(row: ConversationRow): HouseConversation {
  return {
    id: row.id,
    houseId: row.house_id,
    guestId: row.guest_id,
    guestName: row.guest_name,
    hostId: row.host_id,
    lastMessageAt: row.last_message_at,
    createdAt: row.created_at,
  };
}

export function houseMessageFromRow(row: HouseMessageRow): HouseMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    readAt: row.read_at ?? null,
  };
}

const CONVERSATION_COLUMNS =
  "id, house_id, guest_id, guest_name, host_id, last_message_at, created_at";

export async function ensureHouseConversation(
  house: House,
  currentUser: Pick<UserProfile, "id" | "name">,
): Promise<HouseConversation> {
  if (!canStartHouseConversation(currentUser.id, house.hostId)) {
    throw new Error(T.chat.ownConversationError);
  }

  const { data: existing, error: selectError } = await supabase
    .from("house_conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("house_id", house.id)
    .eq("guest_id", currentUser.id)
    .maybeSingle();

  if (selectError) throw selectError;
  if (existing) return conversationFromRow(existing);

  const { data: inserted, error: insertError } = await supabase
    .from("house_conversations")
    .insert({
      house_id: house.id,
      guest_id: currentUser.id,
      guest_name: currentUser.name,
      host_id: house.hostId,
    })
    .select(CONVERSATION_COLUMNS)
    .single();

  if (!insertError) return conversationFromRow(inserted);

  // 두 번 동시에 눌러도 같은 집·게스트의 기존 대화를 다시 사용합니다.
  if (insertError.code === "23505") {
    const { data: retried, error: retryError } = await supabase
      .from("house_conversations")
      .select(CONVERSATION_COLUMNS)
      .eq("house_id", house.id)
      .eq("guest_id", currentUser.id)
      .single();
    if (retryError) throw retryError;
    return conversationFromRow(retried);
  }

  throw insertError;
}

export async function fetchHouseConversations(house: House): Promise<HouseConversation[]> {
  const { data, error } = await supabase
    .from("house_conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("house_id", house.id)
    .eq("host_id", house.hostId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data.map(conversationFromRow);
}

export async function fetchMyHouseConversations(userId: string): Promise<HouseConversation[]> {
  const { data, error } = await supabase
    .from("house_conversations")
    .select(CONVERSATION_COLUMNS)
    .or(`guest_id.eq.${userId},host_id.eq.${userId}`)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(conversationFromRow);
}

export async function fetchHouseMessages(
  conversation: HouseConversation,
  userId: string,
): Promise<HouseMessage[]> {
  if (!canAccessHouseConversation(userId, conversation)) throw new Error(T.chat.accessDenied);

  const { data, error } = await supabase
    .from("house_messages")
    .select("id, conversation_id, sender_id, body, created_at, read_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw error;
  return data.reverse().map(houseMessageFromRow);
}

export async function sendHouseMessage(
  conversation: HouseConversation,
  userId: string,
  body: string,
): Promise<HouseMessage> {
  if (!canAccessHouseConversation(userId, conversation)) throw new Error(T.chat.accessDenied);

  const trimmedBody = body.trim();
  if (!trimmedBody) throw new Error(T.chat.emptyMessage);
  if (trimmedBody.length > 2000) throw new Error(T.chat.messageTooLong);

  const { data, error } = await supabase
    .from("house_messages")
    .insert({ conversation_id: conversation.id, sender_id: userId, body: trimmedBody })
    .select("id, conversation_id, sender_id, body, created_at, read_at")
    .single();

  if (error) throw error;
  return houseMessageFromRow(data);
}

export async function fetchChatPeople(conversationIds: string[]): Promise<ChatPerson[]> {
  if (!conversationIds.length) return [];
  const { data, error } = await supabase.rpc("get_house_chat_people", { p_conversation_ids: conversationIds });
  if (error) throw error;
  return data;
}

export async function markHouseMessagesRead(conversationId: string, messageIds: string[]): Promise<HouseMessage[]> {
  if (!messageIds.length) return [];
  const { data, error } = await supabase.rpc("mark_house_messages_read", { p_conversation_id: conversationId, p_message_ids: messageIds });
  if (error) throw error;
  return data.map(houseMessageFromRow);
}
