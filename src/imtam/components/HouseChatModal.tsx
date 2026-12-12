import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  ensureHouseConversation,
  fetchHouseConversations,
  fetchHouseMessages,
  houseMessageFromRow,
  sendHouseMessage,
  type HouseConversation,
  type HouseMessage,
  type HouseMessageRow,
} from "../chatService";
import { T } from "../strings";
import type { House, UserProfile } from "../types";

interface HouseChatModalProps {
  house: House;
  currentUser: Pick<UserProfile, "id" | "name">;
  open: boolean;
  onClose: () => void;
  initialConversationId?: string;
}

function formatMessageTime(value: string): string {
  const date = new Date(value);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  return date.toLocaleString("ko-KR", {
    ...(isToday ? {} : { month: "numeric", day: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HouseChatModal({ house, currentUser, open, onClose, initialConversationId }: HouseChatModalProps) {
  const isHost = currentUser.id === house.hostId;
  const [conversation, setConversation] = useState<HouseConversation | null>(null);
  const [conversations, setConversations] = useState<HouseConversation[]>([]);
  const [messages, setMessages] = useState<HouseMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError("");
    setConversation(null);
    setConversations([]);
    setMessages([]);

    const load = async () => {
      try {
        if (isHost) {
          const rows = await fetchHouseConversations(house);
          if (!alive) return;
          setConversations(rows);
          setConversation(rows.find((row) => row.id === initialConversationId) ?? rows[0] ?? null);
        } else {
          const row = await ensureHouseConversation(house, currentUser);
          if (!alive) return;
          setConversation(row);
          setConversations([row]);
        }
      } catch (cause) {
        console.error("House chat load error", cause);
        if (alive) setError(T.chat.loadFailed);
      } finally {
        if (alive) setLoading(false);
      }
    };

    void load();
    return () => {
      alive = false;
    };
  }, [open, house, currentUser, isHost, initialConversationId]);

  useEffect(() => {
    if (!open || !conversation) return;
    let alive = true;
    setMessagesLoading(true);
    setError("");

    fetchHouseMessages(conversation, currentUser.id)
      .then((rows) => {
        if (alive) setMessages(rows);
      })
      .catch((cause) => {
        console.error("House messages load error", cause);
        if (alive) setError(T.chat.messagesLoadFailed);
      })
      .finally(() => {
        if (alive) setMessagesLoading(false);
      });

    const channel = supabase
      .channel(`house-messages-${conversation.id}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "house_messages",
          filter: `conversation_id=eq.${conversation.id}`,
        },
        (payload) => {
          const incoming = houseMessageFromRow(payload.new as HouseMessageRow);
          setMessages((previous) =>
            previous.some((message) => message.id === incoming.id)
              ? previous
              : [...previous, incoming],
          );
        },
      )
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [open, conversation, currentUser.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const handleSend = async () => {
    if (!conversation || sending || !draft.trim()) return;
    setSending(true);
    setError("");
    try {
      const sent = await sendHouseMessage(conversation, currentUser.id, draft);
      setMessages((previous) =>
        previous.some((message) => message.id === sent.id) ? previous : [...previous, sent],
      );
      setDraft("");
    } catch (cause) {
      console.error("House message send error", cause);
      setError(cause instanceof Error && cause.message ? cause.message : T.chat.sendFailed);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="z-[70] flex h-[min(680px,calc(100dvh-32px))] w-[calc(100vw-24px)] max-w-[440px] flex-col gap-0 overflow-hidden rounded-[10px] border-neutral-200 bg-white p-0 shadow-2xl">
        <DialogHeader className="shrink-0 border-b border-neutral-200 px-5 py-4 pr-12 text-left">
          <DialogTitle className="flex items-center gap-2 text-base font-black text-neutral-900">
            <MessageCircle className="h-4 w-4 text-[#008000]" />
            {isHost
              ? T.chat.hostTitle
              : T.chat.guestTitlePrefix + house.hostName + T.chat.guestTitleSuffix}
          </DialogTitle>
          <DialogDescription className="truncate text-xs text-neutral-500">
            {house.title}
          </DialogDescription>
        </DialogHeader>

        {isHost && conversations.length > 0 && (
          <div className="shrink-0 border-b border-neutral-100 bg-neutral-50 px-4 py-2.5">
            <label className="flex items-center gap-2 text-xs font-bold text-neutral-600">
              <span className="shrink-0">{T.chat.guestSelectLabel}</span>
              <select
                value={conversation?.id ?? ""}
                onChange={(event) => {
                  setConversation(
                    conversations.find((item) => item.id === event.target.value) ?? null,
                  );
                  setMessages([]);
                }}
                className="min-w-0 flex-1 rounded-[10px] border border-neutral-200 bg-white px-3 py-2 text-xs font-bold text-neutral-800 outline-none focus:border-[#008000]"
              >
                {conversations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.guestName}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto bg-neutral-50 px-4 py-4">
          {loading || messagesLoading ? (
            <div className="flex h-full items-center justify-center text-neutral-400">
              <Loader2 className="h-5 w-5 animate-spin" aria-label={T.chat.loading} />
            </div>
          ) : isHost && !conversation ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <MessageCircle className="h-8 w-8 text-neutral-300" />
              <p className="text-sm font-bold text-neutral-500">{T.chat.noConversations}</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <MessageCircle className="h-8 w-8 text-neutral-300" />
              <p className="text-sm font-bold text-neutral-500">{T.chat.emptyTitle}</p>
              <p className="text-xs leading-relaxed text-neutral-400">
                {isHost ? T.chat.emptyHostDescription : T.chat.emptyGuestDescription}
              </p>
            </div>
          ) : (
            <div className="space-y-3" aria-live="polite">
              {messages.map((message) => {
                const mine = message.senderId === currentUser.id;
                return (
                  <div
                    key={message.id}
                    className={`flex ${mine ? "justify-end" : "justify-start"}`}
                  >
                    <div className={`max-w-[82%] ${mine ? "items-end" : "items-start"}`}>
                      <div
                        className={`whitespace-pre-wrap break-words rounded-[10px] px-3.5 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? "bg-filter text-filter-surface"
                            : "border border-neutral-200 bg-white text-neutral-800"
                        }`}
                      >
                        {message.body}
                      </div>
                      <p
                        className={`mt-1 text-[10px] text-neutral-400 ${mine ? "text-right" : "text-left"}`}
                      >
                        {formatMessageTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="shrink-0 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-600">
            {error}
          </p>
        )}

        {conversation && (
          <form
            className="shrink-0 border-t border-neutral-200 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSend();
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void handleSend();
                  }
                }}
                aria-label={T.chat.inputLabel}
                placeholder={T.chat.inputPlaceholder}
                maxLength={2000}
                rows={2}
                className="max-h-28 min-h-[44px] flex-1 resize-none rounded-[10px] border border-neutral-200 bg-white px-3 py-2.5 text-sm text-neutral-800 outline-none placeholder:text-neutral-400 focus:border-[#008000]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[#008000] bg-white px-3.5 text-xs font-bold text-[#008000] transition-colors hover:bg-[#008000] hover:text-white disabled:cursor-not-allowed disabled:border-neutral-200 disabled:text-neutral-300 disabled:hover:bg-white"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {T.chat.send}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
