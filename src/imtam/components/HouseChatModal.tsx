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
  fetchChatPeople,
  markHouseMessagesRead,
  type ChatPerson,
  type HouseConversation,
  type HouseMessage,
  type HouseMessageRow,
} from "../chatService";
import { T } from "../strings";
import type { House, UserProfile } from "../types";
import { mergeChatMessage, unreadIncomingIds } from "../chatRules";
import ChatAvatar from "./ChatAvatar";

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
  const [threads, setThreads] = useState<Record<string, HouseMessage[]>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pendingSends, setPendingSends] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeConversationId = useRef<string | null>(null);
  activeConversationId.current = conversation?.id ?? null;
  const messages = conversation ? threads[conversation.id] ?? [] : [];
  const draft = conversation ? drafts[conversation.id] ?? "" : "";
  const sending = conversation ? pendingSends[conversation.id] ?? false : false;
  const otherId = isHost ? conversation?.guestId : house.hostId;
  const other = people.find((person) => person.id === otherId);
  const otherName = other?.name || (isHost ? conversation?.guestName : house.hostName) || T.chat.guestLabel;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError("");
    setConversation(null);
    setConversations([]);
    setThreads({});

    const load = async () => {
      try {
        if (isHost) {
          const rows = await fetchHouseConversations(house);
          if (!alive) return;
          setConversations(rows);
          setConversation(rows.find((row) => row.id === initialConversationId) ?? rows[0] ?? null);
          const profiles = await fetchChatPeople(rows.map((row) => row.id));
          if (alive) setPeople(profiles);
        } else {
          const row = await ensureHouseConversation(house, currentUser);
          if (!alive) return;
          setConversation(row);
          setConversations([row]);
          const profiles = await fetchChatPeople([row.id]);
          if (alive) setPeople(profiles);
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

    const refresh = () => fetchHouseMessages(conversation, currentUser.id)
      .then((rows) => {
        if (alive) setThreads((previous) => ({ ...previous, [conversation.id]: rows.reduce((merged, row) => mergeChatMessage(merged, row), previous[conversation.id] ?? []) }));
      })
      .catch((cause) => {
        console.error("House messages load error", cause);
        if (alive) setError(T.chat.messagesLoadFailed);
      })
      .finally(() => {
        if (alive) setMessagesLoading(false);
      });
    void refresh();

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
          if (!alive) return;
          const incoming = houseMessageFromRow(payload.new as HouseMessageRow);
          setThreads((previous) => ({ ...previous, [conversation.id]: mergeChatMessage(previous[conversation.id] ?? [], incoming) }));
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "house_messages", filter: `conversation_id=eq.${conversation.id}` }, (payload) => {
        if (!alive) return;
        const incoming = houseMessageFromRow(payload.new as HouseMessageRow);
        setThreads((previous) => ({ ...previous, [conversation.id]: mergeChatMessage(previous[conversation.id] ?? [], incoming) }));
      })
      .subscribe((status) => { if (status === "SUBSCRIBED" && alive) void refresh(); });

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [open, conversation, currentUser.id]);

  useEffect(() => {
    if (!open || !conversation || loading || messagesLoading) return;
    let alive = true;
    let pending = false;
    const markRead = async () => {
      if (document.visibilityState !== "visible" || pending) return;
      const ids = unreadIncomingIds(messages, currentUser.id);
      if (!ids.length) return;
      pending = true;
      try {
        const rows = await markHouseMessagesRead(conversation.id, ids);
        if (alive) setThreads((previous) => ({ ...previous, [conversation.id]: rows.reduce((merged, row) => mergeChatMessage(merged, row), previous[conversation.id] ?? []) }));
      } catch {
        if (alive) setError(T.chat.readFailed);
      } finally { pending = false; }
    };
    void markRead();
    document.addEventListener("visibilitychange", markRead);
    window.addEventListener("focus", markRead);
    return () => { alive = false; document.removeEventListener("visibilitychange", markRead); window.removeEventListener("focus", markRead); };
  }, [open, conversation, messages, currentUser.id, loading, messagesLoading]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const handleSend = async () => {
    if (!conversation || sending || !draft.trim()) return;
    const id = conversation.id;
    const text = draft;
    setPendingSends((previous) => ({ ...previous, [id]: true }));
    setError("");
    try {
      const sent = await sendHouseMessage(conversation, currentUser.id, draft);
      setThreads((previous) => ({ ...previous, [id]: mergeChatMessage(previous[id] ?? [], sent) }));
      setDrafts((previous) => ({ ...previous, [id]: previous[id] === text ? "" : previous[id] ?? "" }));
    } catch (cause) {
      console.error("House message send error", cause);
      if (activeConversationId.current === id) setError(cause instanceof Error && cause.message ? cause.message : T.chat.sendFailed);
    } finally {
      setPendingSends((previous) => ({ ...previous, [id]: false }));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="z-[70] flex h-[min(680px,calc(100dvh-32px))] w-[calc(100vw-24px)] max-w-[520px] flex-col gap-0 overflow-hidden rounded-[10px] border-neutral-200 bg-white p-0 shadow-none">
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
          <div aria-label={T.chat.guestSelectLabel} className="flex max-h-40 shrink-0 flex-col gap-1 overflow-y-auto border-b border-border bg-background p-2">
            {conversations.map((item) => {
              const person = people.find((row) => row.id === item.guestId);
              return <button key={item.id} type="button" aria-label={person?.name || item.guestName} aria-pressed={conversation?.id === item.id}
                onClick={() => { if (conversation?.id === item.id) return; setMessagesLoading(true); setError(""); setConversation(item); }}
                className={`flex min-h-14 items-center gap-3 rounded-[10px] border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-filter ${conversation?.id === item.id ? "border-filter bg-muted" : "border-transparent bg-background"}`}>
                <ChatAvatar name={person?.name || item.guestName} avatar={person?.avatar} />
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{person?.name || item.guestName}</span>
                <MessageCircle className="size-4 shrink-0 text-filter" />
              </button>;
            })}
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
                    className={`flex items-start gap-2 ${mine ? "justify-end" : "justify-start"}`}
                  >
                    {!mine && <ChatAvatar name={otherName} avatar={other?.avatar || (!isHost ? house.hostAvatar : "")} />}
                    <div className="min-w-0 max-w-[78%]">
                      {!mine && <p className="mb-1 text-xs text-muted-foreground">{otherName}</p>}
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
                        {mine && <span className="ml-2" aria-live="polite">{message.readAt ? T.chat.read : T.chat.unread}</span>}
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
                onChange={(event) => { const value = event.target.value; setDrafts((previous) => ({ ...previous, [conversation.id]: value })); }}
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
