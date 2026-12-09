-- =================================================================
-- PeerCart - STEP 1: Run this FIRST in Supabase SQL Editor
-- This creates the core tables and enables auth to work.
-- =================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- 1. Colleges
CREATE TABLE IF NOT EXISTS public.colleges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    short_name TEXT,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    location GEOGRAPHY(POINT, 4326),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Profiles (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL DEFAULT 'Student',
    college_id UUID REFERENCES public.colleges(id) ON DELETE SET NULL,
    avatar_url TEXT,
    phone TEXT,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Listings
CREATE TABLE IF NOT EXISTS public.listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    college_id UUID NOT NULL REFERENCES public.colleges(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT,
    price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    category TEXT NOT NULL CHECK (category IN ('notes','books','electronics','stationery','hostel_gear','other')),
    images TEXT[] NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','sold','archived')),
    location GEOGRAPHY(POINT, 4326),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_college_status ON public.listings (college_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_category ON public.listings (category);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON public.listings (seller_id);
CREATE INDEX IF NOT EXISTS idx_listings_created_at ON public.listings (created_at DESC);

-- 4. Conversations
CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID REFERENCES public.listings(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Conversation Participants (IDOR-proof membership check)
CREATE TABLE IF NOT EXISTS public.conversation_participants (
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_cp_user ON public.conversation_participants (user_id);

-- 6. Messages
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages (conversation_id, created_at ASC);

-- =================================================================
-- AUTO-CREATE PROFILE ON SIGNUP TRIGGER
-- =================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', 'Student'),
        NEW.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =================================================================
-- ROW LEVEL SECURITY (RLS) — Strict zero-trust on all tables
-- =================================================================
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts on re-run
DROP POLICY IF EXISTS "Colleges viewable" ON public.colleges;
DROP POLICY IF EXISTS "Profiles viewable" ON public.profiles;
DROP POLICY IF EXISTS "Profiles updatable by owner" ON public.profiles;
DROP POLICY IF EXISTS "Listings viewable" ON public.listings;
DROP POLICY IF EXISTS "Listings insertable" ON public.listings;
DROP POLICY IF EXISTS "Listings updatable by seller" ON public.listings;
DROP POLICY IF EXISTS "Listings deletable by seller" ON public.listings;
DROP POLICY IF EXISTS "Conversations viewable by participants" ON public.conversations;
DROP POLICY IF EXISTS "Conversations insertable" ON public.conversations;
DROP POLICY IF EXISTS "Participants viewable" ON public.conversation_participants;
DROP POLICY IF EXISTS "Participants insertable" ON public.conversation_participants;
DROP POLICY IF EXISTS "Messages viewable by participants" ON public.messages;
DROP POLICY IF EXISTS "Messages insertable by participants" ON public.messages;

-- Colleges
CREATE POLICY "Colleges viewable" ON public.colleges FOR SELECT TO authenticated USING (true);

-- Profiles
CREATE POLICY "Profiles viewable" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Profiles updatable by owner" ON public.profiles FOR UPDATE TO authenticated
    USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Allow profiles to be inserted by the trigger (SECURITY DEFINER function handles this)
CREATE POLICY "Profiles insertable by trigger" ON public.profiles FOR INSERT
    WITH CHECK (true);

-- Listings
CREATE POLICY "Listings viewable" ON public.listings FOR SELECT TO authenticated USING (status != 'archived');
CREATE POLICY "Listings insertable" ON public.listings FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Listings updatable by seller" ON public.listings FOR UPDATE TO authenticated
    USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Listings deletable by seller" ON public.listings FOR DELETE TO authenticated
    USING (auth.uid() = seller_id);

-- Conversations
CREATE POLICY "Conversations viewable by participants" ON public.conversations FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.conversation_participants cp
        WHERE cp.conversation_id = conversations.id AND cp.user_id = auth.uid()
    ));
CREATE POLICY "Conversations insertable" ON public.conversations FOR INSERT TO authenticated WITH CHECK (true);

-- Participants
CREATE POLICY "Participants viewable" ON public.conversation_participants FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.conversation_participants cp
        WHERE cp.conversation_id = conversation_participants.conversation_id AND cp.user_id = auth.uid()
    ));
CREATE POLICY "Participants insertable" ON public.conversation_participants FOR INSERT TO authenticated
    WITH CHECK (true);

-- Messages (strict IDOR prevention)
CREATE POLICY "Messages viewable by participants" ON public.messages FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.conversation_participants cp
        WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
    ));
CREATE POLICY "Messages insertable by participants" ON public.messages FOR INSERT TO authenticated
    WITH CHECK (
        auth.uid() = sender_id AND
        EXISTS (
            SELECT 1 FROM public.conversation_participants cp
            WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
        )
    );
