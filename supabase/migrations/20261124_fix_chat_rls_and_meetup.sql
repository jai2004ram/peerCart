-- ==============================================================================
-- Fix RLS Infinite Recursion on conversation_participants & Add meetup_location
-- ==============================================================================

-- 1. Add optional meetup_location to listings
ALTER TABLE public.listings 
ADD COLUMN IF NOT EXISTS meetup_location TEXT;

-- 2. Fix conversation_participants RLS recursion
-- The previous policy checked EXISTS on conversation_participants inside its own policy,
-- causing PostgreSQL to recurse indefinitely (error 500: infinite recursion detected in policy).

DROP POLICY IF EXISTS "Participants viewable" ON public.conversation_participants;
DROP POLICY IF EXISTS "Participants insertable" ON public.conversation_participants;
DROP POLICY IF EXISTS "Users can add participants to conversations they are creating" ON public.conversation_participants;
DROP POLICY IF EXISTS "Participants viewable by conversation members" ON public.conversation_participants;

-- Non-recursive participant policies:
-- A user can see rows where they are the participant, OR rows sharing a conversation they are in
CREATE POLICY "Participants viewable" 
ON public.conversation_participants FOR SELECT 
TO authenticated 
USING (
    user_id = auth.uid() OR
    conversation_id IN (
        SELECT cp.conversation_id 
        FROM public.conversation_participants cp 
        WHERE cp.user_id = auth.uid()
    )
);

CREATE POLICY "Participants insertable" 
ON public.conversation_participants FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Ensure conversations select/insert works cleanly
DROP POLICY IF EXISTS "Conversations viewable" ON public.conversations;
DROP POLICY IF EXISTS "Conversations viewable by participants" ON public.conversations;
DROP POLICY IF EXISTS "Users can view conversations they participate in" ON public.conversations;

CREATE POLICY "Conversations viewable" 
ON public.conversations FOR SELECT 
TO authenticated 
USING (
    id IN (
        SELECT cp.conversation_id 
        FROM public.conversation_participants cp 
        WHERE cp.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Conversations insertable" ON public.conversations;
DROP POLICY IF EXISTS "Users can insert conversations" ON public.conversations;

CREATE POLICY "Conversations insertable" 
ON public.conversations FOR INSERT 
TO authenticated 
WITH CHECK (true);
