# PeerCart Supabase Setup Guide

## How to Apply Database Migrations & Security Rules

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Open your project (or create a new project)
3. Navigate to **SQL Editor** in the left sidebar
4. Copy and paste the entire contents of `supabase/migrations/20261124_init_peer_cart.sql`
5. Click **Run**

## Storage Buckets Setup
In **Storage** -> **Create New Bucket**:
1. Create a public bucket named `listing-images`
2. Add the following policy in Storage Policies:
   - **SELECT**: Public (anyone can view images)
   - **INSERT**: Authenticated users only, where `auth.uid() = (storage.foldername(name))[1]`
   - **DELETE**: Authenticated users only, where `auth.uid() = (storage.foldername(name))[1]`

## Security & Architecture Highlights
- **Row Level Security (RLS)** is enabled on 100% of tables.
- **IDOR Protection:** All inserts/updates strictly compare with `auth.uid()`.
- **PostGIS Distance Search:** `get_nearby_listings()` enables sub-second geographic discovery around campuses.
- **Direct Messaging Privacy:** Only authenticated conversation participants can query or send messages.
