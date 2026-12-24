import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchMyHouseConversations, fetchChatPeople, type ChatPerson, type HouseConversation } from "../chatService";
import { fetchHouseFull } from "../dbService";
import { T } from "../strings";
import type { House, UserProfile } from "../types";
import HouseChatModal from "./HouseChatModal";
import ChatAvatar from "./ChatAvatar";

interface ChatDashboardProps {
  houses: House[];
  currentUser: UserProfile;
  onBrowse: () => void;
}

export default function ChatDashboard({ houses, currentUser, onBrowse }: ChatDashboardProps) {
  const [conversations, setConversations] = useState<HouseConversation[]>([]);
  const [people, setPeople] = useState<ChatPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ house: House; conversationId: string } | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchMyHouseConversations(currentUser.id);
      setConversations(rows);
      setPeople(await fetchChatPeople(rows.map((row) => row.id)));
    } catch {
      setError(T.chat.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

  useEffect(() => { void load(); }, [load]);

  const openConversation = async (conversation: HouseConversation) => {
    setOpeningId(conversation.id);
    setError("");
    try {
      const house = houses.find((item) => item.id === conversation.houseId)
        ?? await fetchHouseFull(conversation.houseId);
      if (!house) throw new Error(T.chat.houseUnavailable);
      setSelected({ house, conversationId: conversation.id });
    } catch {
      setError(T.chat.houseUnavailable);
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <section className="space-y-5 animate-fadeIn">
      <h1 className="flex items-center gap-2 text-lg font-bold text-foreground">
        <MessageCircle className="size-5 text-filter" />{T.chat.dashboardTitle}
      </h1>
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
        {error}<Button variant="filter" size="sm" onClick={() => void load()}>{T.chat.retry}</Button>
      </div>}
      {loading ? <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-filter" aria-label={T.chat.loading} /></div>
        : conversations.length === 0 ? <div className="flex flex-col items-center gap-4 py-16 text-center">
          <MessageCircle className="size-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{T.chat.dashboardEmpty}</p>
          <Button variant="filter" className="rounded-[10px]" onClick={onBrowse}>{T.chat.browseHouses}</Button>
        </div> : <div className="space-y-2">
          {conversations.map((conversation) => {
            const house = houses.find((item) => item.id === conversation.houseId);
            const isHost = conversation.hostId === currentUser.id;
            const person = people.find((row) => row.id === (isHost ? conversation.guestId : conversation.hostId));
            const name = person?.name || (isHost ? conversation.guestName : house?.hostName) || T.chat.hostLabel;
            return <Button key={conversation.id} variant="outline"
              disabled={openingId !== null}
              onClick={() => void openConversation(conversation)}
              className="h-auto min-h-24 w-full justify-start gap-3 rounded-[10px] border-border bg-background p-4 text-left shadow-none">
              <ChatAvatar name={name} avatar={person?.avatar || (!isHost ? house?.hostAvatar : "")} />
              <span className="min-w-0 flex-1 space-y-1 whitespace-normal">
                <span className="flex items-center gap-2 font-bold text-foreground"><span className="truncate">{name}</span><MessageCircle className="size-4 shrink-0 text-filter" /></span>
                <span className="block truncate text-xs text-muted-foreground">
                  {house?.title ?? T.chat.dashboardTitle}
                </span>
                {conversation.lastMessageAt && <span className="block text-xs text-muted-foreground">
                  {new Date(conversation.lastMessageAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>}
              </span>
              {openingId === conversation.id ? <Loader2 className="animate-spin" /> : <ChevronRight className="text-muted-foreground" />}
            </Button>;
          })}
        </div>}
      {selected && <HouseChatModal house={selected.house} currentUser={currentUser} open
        initialConversationId={selected.conversationId}
        onClose={() => { setSelected(null); void load(); }} />}
    </section>
  );
}