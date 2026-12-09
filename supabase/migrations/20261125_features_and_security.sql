-- ==============================================================================
-- PeerCart – Profile Extensions, Product Requests, Indexes & Account Deletion
-- Run this in Supabase SQL Editor.
-- ==============================================================================

-- 1. EXTEND PROFILES TABLE (Email, Course, Batch Year, Optional Current Location)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS course TEXT,
  ADD COLUMN IF NOT EXISTS graduation_year TEXT,
  ADD COLUMN IF NOT EXISTS current_location TEXT;

-- Backfill existing emails from auth.users into public.profiles
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND p.email IS NULL;

-- 2. CREATE PRODUCT REQUESTS ("Wanted on Campus") TABLE
CREATE TABLE IF NOT EXISTS public.product_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  college_id UUID REFERENCES public.colleges(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  max_budget NUMERIC(10, 2),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled', 'closed')),
  created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Indexes for high-scale performance (lakhs of users)
CREATE INDEX IF NOT EXISTS idx_requests_status_created ON public.product_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_college ON public.product_requests (college_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_seller_status ON public.listings (seller_id, status);

-- 3. STRICT ROW LEVEL SECURITY ON PRODUCT REQUESTS
ALTER TABLE public.product_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Requests viewable by authenticated" ON public.product_requests;
DROP POLICY IF EXISTS "Users can insert own requests" ON public.product_requests;
DROP POLICY IF EXISTS "Users can update own requests" ON public.product_requests;
DROP POLICY IF EXISTS "Users can delete own requests" ON public.product_requests;

CREATE POLICY "Requests viewable by authenticated"
  ON public.product_requests FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Users can insert own requests"
  ON public.product_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own requests"
  ON public.product_requests FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own requests"
  ON public.product_requests FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 4. ENABLE REALTIME FOR PRODUCT REQUESTS
ALTER TABLE public.product_requests REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'product_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.product_requests;
  END IF;
END $$;

-- 5. SECURE SELF-SERVICE ACCOUNT DELETION RPC
-- Uses auth.uid() directly so a user can ONLY delete their own account (zero IDOR risk)
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID
LANGUAGE plpgsql    
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Delete auth user; cascades to profiles, listings, requests, messages, etc.
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

-- 5. Persistent Saved Listings (Wishlist / Bookmarks)
CREATE TABLE IF NOT EXISTS public.saved_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, listing_id)
);

ALTER TABLE public.saved_listings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own saved listings"
  ON public.saved_listings FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can save listings"
  ON public.saved_listings FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unsave their own listings"
  ON public.saved_listings FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX give me tIF NOT EXISTS idx_saved_listings_user ON public.saved_listings(user_id);

-- 6. Allow new categories (cycles, fashion, instruments) on listings
ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_category_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_category_check
  CHECK (category IN ('notes', 'books', 'electronics', 'stationery', 'hostel_gear', 'cycles', 'fashion', 'instruments', 'mobile_electronics', 'furniture_appliances', 'clothing_footwear', 'daily_essentials', 'other'));

-- 7. User Reports table (for reporting suspicious/abusive users)
CREATE TABLE IF NOT EXISTS public.user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can submit reports"
  ON public.user_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Users can view their own submitted reports"
  ON public.user_reports FOR SELECT
  USING (auth.uid() = reporter_id);

-- 8. Privacy visibility toggles on profiles (all default false)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS show_email BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_phone BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_location BOOLEAN NOT NULL DEFAULT false;

-- 9. Add urgency to product_requests
ALTER TABLE public.product_requests
  ADD COLUMN IF NOT EXISTS urgency TEXT NOT NULL DEFAULT 'normal'
  CHECK (urgency IN ('urgent', 'normal', 'flexible'));

-- 10. Push notification token for chat notifications (private per user)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS push_token TEXT;

-- 11. Allow WhatsApp messaging toggle (default false)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS allow_whatsapp BOOLEAN NOT NULL DEFAULT false;
