import { UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function ChatAvatar({ name, avatar }: { name: string; avatar?: string }) {
  return <Avatar className="size-10 shrink-0 border border-border">
    <AvatarImage src={avatar || undefined} alt={name} className="object-cover" />
    <AvatarFallback className="bg-muted text-filter"><UserRound className="size-5" /></AvatarFallback>
  </Avatar>;
}