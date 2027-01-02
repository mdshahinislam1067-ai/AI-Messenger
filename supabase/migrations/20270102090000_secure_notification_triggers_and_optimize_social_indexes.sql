-- Security and query-performance hardening for Bondhu social features.
-- Applied to the Bondhu Supabase production project as migration
-- secure_notification_triggers_and_optimize_social_indexes.

REVOKE ALL ON FUNCTION public.bondhu_notify_comment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bondhu_notify_follow() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bondhu_notify_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bondhu_notify_reaction() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS call_signals_conversation_id_idx ON public.call_signals (conversation_id);
CREATE INDEX IF NOT EXISTS call_signals_sender_id_idx ON public.call_signals (sender_id);
CREATE INDEX IF NOT EXISTS comments_author_id_idx ON public.comments (author_id);
CREATE INDEX IF NOT EXISTS conversation_members_user_id_idx ON public.conversation_members (user_id);
CREATE INDEX IF NOT EXISTS conversations_created_by_idx ON public.conversations (created_by);
CREATE INDEX IF NOT EXISTS follows_following_id_idx ON public.follows (following_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS notifications_actor_id_idx ON public.notifications (actor_id);
CREATE INDEX IF NOT EXISTS post_reactions_user_id_idx ON public.post_reactions (user_id);
CREATE INDEX IF NOT EXISTS stories_author_id_idx ON public.stories (author_id);

DROP INDEX IF EXISTS public.notifications_user_idx;

ALTER POLICY "Members view conversations" ON public.conversations
USING (EXISTS (
  SELECT 1 FROM public.conversation_members m
  WHERE m.conversation_id = conversations.id
    AND m.user_id = (SELECT auth.uid())
));

ALTER POLICY "Senders update own messages" ON public.messages
USING (sender_id = (SELECT auth.uid()))
WITH CHECK (sender_id = (SELECT auth.uid()));

ALTER POLICY "Senders delete own messages" ON public.messages
USING (sender_id = (SELECT auth.uid()));
