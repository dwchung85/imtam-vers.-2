ALTER TABLE public.house_messages ADD COLUMN read_at timestamptz;
CREATE FUNCTION public.mark_house_messages_read(p_conversation_id uuid, p_message_ids uuid[]) RETURNS SETOF public.house_messages LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.house_conversations c WHERE c.id=p_conversation_id AND auth.uid() IN (c.guest_id,c.host_id)) THEN RAISE EXCEPTION 'Access denied'; END IF;
RETURN QUERY UPDATE public.house_messages m SET read_at=now() WHERE m.conversation_id=p_conversation_id AND m.id=ANY(p_message_ids) AND m.sender_id<>auth.uid() AND m.read_at IS NULL RETURNING m.*;
END; $$;
REVOKE ALL ON FUNCTION public.mark_house_messages_read(uuid,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_house_messages_read(uuid,uuid[]) TO authenticated;
CREATE FUNCTION public.get_house_chat_people(p_conversation_ids uuid[]) RETURNS TABLE(id uuid, name text, avatar text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
SELECT DISTINCT p.id,p.name,p.avatar FROM public.profiles p JOIN public.house_conversations c ON p.id IN (c.guest_id,c.host_id) WHERE c.id=ANY(p_conversation_ids) AND auth.uid() IN (c.guest_id,c.host_id);
$$;
REVOKE ALL ON FUNCTION public.get_house_chat_people(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_house_chat_people(uuid[]) TO authenticated;