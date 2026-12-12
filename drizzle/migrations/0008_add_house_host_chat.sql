CREATE TABLE public.house_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id uuid NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  guest_name text NOT NULL DEFAULT '',
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT house_conversations_house_guest_unique UNIQUE (house_id, guest_id),
  CONSTRAINT house_conversations_distinct_people CHECK (guest_id <> host_id)
);

GRANT SELECT, INSERT ON public.house_conversations TO authenticated;
GRANT ALL ON public.house_conversations TO service_role;

ALTER TABLE public.house_conversations ENABLE ROW LEVEL SECURITY;

CREATE INDEX house_conversations_guest_idx ON public.house_conversations (guest_id, created_at DESC);
CREATE INDEX house_conversations_host_house_idx ON public.house_conversations (host_id, house_id, last_message_at DESC NULLS LAST, created_at DESC);

CREATE POLICY "Participants can view house conversations"
ON public.house_conversations FOR SELECT TO authenticated
USING ((select auth.uid()) = guest_id OR (select auth.uid()) = host_id);

CREATE POLICY "Guests can start conversations with listing hosts"
ON public.house_conversations FOR INSERT TO authenticated
WITH CHECK (
  (select auth.uid()) = guest_id
  AND guest_id <> host_id
  AND EXISTS (
    SELECT 1 FROM public.houses h
    WHERE h.id = house_id AND h.host_id = host_id
  )
);

CREATE TABLE public.house_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.house_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT house_messages_body_length CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000)
);

GRANT SELECT, INSERT ON public.house_messages TO authenticated;
GRANT ALL ON public.house_messages TO service_role;

ALTER TABLE public.house_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX house_messages_conversation_idx ON public.house_messages (conversation_id, created_at, id);
CREATE INDEX house_messages_sender_idx ON public.house_messages (sender_id);

CREATE POLICY "Participants can view house messages"
ON public.house_messages FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.house_conversations c
    WHERE c.id = conversation_id
      AND ((select auth.uid()) = c.guest_id OR (select auth.uid()) = c.host_id)
  )
);

CREATE POLICY "Participants can send house messages"
ON public.house_messages FOR INSERT TO authenticated
WITH CHECK (
  (select auth.uid()) = sender_id
  AND EXISTS (
    SELECT 1 FROM public.house_conversations c
    WHERE c.id = conversation_id
      AND ((select auth.uid()) = c.guest_id OR (select auth.uid()) = c.host_id)
  )
);

CREATE FUNCTION public.touch_house_conversation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.house_conversations
  SET last_message_at = NEW.created_at
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.touch_house_conversation() FROM public, anon, authenticated;

CREATE TRIGGER touch_house_conversation_after_message
AFTER INSERT ON public.house_messages
FOR EACH ROW EXECUTE FUNCTION public.touch_house_conversation();

ALTER PUBLICATION supabase_realtime ADD TABLE public.house_messages;
