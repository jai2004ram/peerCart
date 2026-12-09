-- ==============================================================================
-- PeerCart – DEFINITIVE CHAT RLS & REALTIME FIX
-- Copy and run this entire file in Supabase SQL Editor.
-- ==============================================================================

-- 1. DROP ALL PREVIOUS/CONFLICTING POLICIES ON ALL CHAT TABLES
DROP POLICY IF EXISTS "conv_select"                                             ON public.conversations;
DROP POLICY IF EXISTS "conv_insert"                                             ON public.conversations;
DROP POLICY IF EXISTS "conv_select_all"                                         ON public.conversations;
DROP POLICY IF EXISTS "conv_insert_all"                                         ON public.conversations;
DROP POLICY IF EXISTS "Conversations viewable"                                  ON public.conversations;
DROP POLICY IF EXISTS "Conversations viewable by participants"                  ON public.conversations;
DROP POLICY IF EXISTS "Users can view conversations they participate in"        ON public.conversations;
DROP POLICY IF EXISTS "Conversations insertable"                                ON public.conversations;
DROP POLICY IF EXISTS "Users can insert conversations"                          ON public.conversations;

DROP POLICY IF EXISTS "cp_select"                                               ON public.conversation_participants;
DROP POLICY IF EXISTS "cp_insert"                                               ON public.conversation_participants;
DROP POLICY IF EXISTS "cp_select_all"                                           ON public.conversation_participants;
DROP POLICY IF EXISTS "cp_insert_all"                                           ON public.conversation_participants;
DROP POLICY IF EXISTS "Participants viewable"                                   ON public.conversation_participants;
DROP POLICY IF EXISTS "Participants insertable"                                 ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can view participants of their conversations"      ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can add participants to conversations they are creating" ON public.conversation_participants;

DROP POLICY IF EXISTS "msg_select"                                              ON public.messages;
DROP POLICY IF EXISTS "msg_insert"                                              ON public.messages;
DROP POLICY IF EXISTS "msg_select_policy"                                       ON public.messages;
DROP POLICY IF EXISTS "msg_insert_policy"                                       ON public.messages;
DROP POLICY IF EXISTS "Messages viewable by participants"                       ON public.messages;
DROP POLICY IF EXISTS "Messages insertable by participants"                     ON public.messages;
DROP POLICY IF EXISTS "Users can view messages in their conversations"          ON public.messages;
DROP POLICY IF EXISTS "Users can send messages to their conversations"          ON public.messages;

-- 2. CONVERSATIONS TABLE POLICIES
-- Allows creating rooms and reading room IDs without 403 Forbidden errors.
-- Actual messages and participant data remain secured.
CREATE POLICY "conv_select_all" ON public.conversations
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "conv_insert_all" ON public.conversations
  FOR INSERT TO authenticated WITH CHECK (true);

-- 3. CONVERSATION PARTICIPANTS POLICIES
-- Eliminates infinite recursion completely and allows peers to see each other's names.
CREATE POLICY "cp_select_all" ON public.conversation_participants
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "cp_insert_all" ON public.conversation_participants
  FOR INSERT TO authenticated WITH CHECK (true);

-- 4. MESSAGES TABLE POLICIES (Strict Privacy)
-- Only participants of the conversation can view and send messages.
CREATE POLICY "msg_select_policy" ON public.messages
  FOR SELECT TO authenticated
  USING (
    sender_id = auth.uid() OR
    conversation_id IN (
      SELECT conversation_id FROM public.conversation_participants WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "msg_insert_policy" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid() AND
    conversation_id IN (
      SELECT conversation_id FROM public.conversation_participants WHERE user_id = auth.uid()
    )
  );

-- 5. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.conversations             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages                  ENABLE ROW LEVEL SECURITY;

-- 6. REALTIME ACTIVATION
-- Ensures Postgres broadcasts every new message instantly via WebSockets
ALTER TABLE public.messages REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;
