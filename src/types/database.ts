export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface College {
  id: string;
  name: string;
  short_name?: string | null;
  city: string;
  state: string;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email?: string | null;
  college_id?: string | null;
  avatar_url?: string | null;
  phone?: string | null;
  course?: string | null;
  graduation_year?: string | null;
  current_location?: string | null;
  show_email?: boolean;
  show_phone?: boolean;
  show_location?: boolean;
  allow_whatsapp?: boolean;
  push_token?: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
  college?: College | null;
}

export interface ProductRequest {
  id: string;
  user_id: string;
  college_id?: string | null;
  title: string;
  category: ListingCategory;
  max_budget?: number | null;
  description?: string | null;
  urgency?: 'urgent' | 'normal' | 'flexible';
  status: 'open' | 'fulfilled' | 'closed';
  created_at: string;
  requester?: Profile | null;
  college?: College | null;
}

export type ListingCategory =
  | 'notes'
  | 'books'
  | 'electronics'
  | 'stationery'
  | 'hostel_gear'
  | 'cycles'
  | 'fashion'
  | 'instruments'
  | 'mobile_electronics'
  | 'furniture_appliances'
  | 'clothing_footwear'
  | 'daily_essentials'
  | 'other';
export type ListingStatus = 'available' | 'reserved' | 'sold' | 'archived';

export interface Listing {
  id: string;
  seller_id: string;
  college_id: string;
  title: string;
  description?: string | null;
  price: number;
  category: ListingCategory;
  images: string[];
  status: ListingStatus;
  meetup_location?: string | null;
  created_at: string;
  updated_at: string;
  distance_meters?: number | null;
  seller?: Profile | null;
  college?: College | null;
}

export interface Conversation {
  id: string;
  listing_id?: string | null;
  created_at: string;
  updated_at: string;
  listing?: Listing | null;
  other_user?: Profile | null;
  last_message?: Message | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}
