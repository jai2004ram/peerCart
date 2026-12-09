# PeerCart 🎓🛒

**PeerCart** is a student-only campus marketplace built for Indian college students to buy, sell, and exchange textbooks, handwritten notes, electronics, cycles, and hostel essentials directly within their campus and nearby colleges.

---

## ✨ Key Features

- **Student-Only Campus Marketplace:** Browse listings filtered by your own campus or nearby Indian colleges.
- **13 Synced Categories:** Notes & PYQs, Textbooks & Novels, Electronics & Gadgets, Stationery & Lab Gear, Hostel & Room Gear, Cycles & Sports, Fashion & Accessories, Instruments & Art, Mobile & Electronics, Furniture & Appliances, Clothing & Footwear, Daily Essentials, and Other.
- **Wanted Requests Board:** Post urgent (`🔥 URGENT`), normal (`🙋 WANTED`), or flexible item requests; urgent requests are pinned to the top in red cards.
- **Real-Time Chat & Offers:** Built-in 1-on-1 chat powered by Supabase Realtime with date separators (`Today`, `Yesterday`, `29 Nov`), suggested quick-reply chips, and in-chat price offers (`Accept` / `Decline`).
- **WhatsApp Direct Connect:** Optional toggle in Profile Settings allowing peers to message you directly on WhatsApp with a pre-filled product/request message and `peercart://` deep link.
- **Privacy-First Profiles:** Email, phone number, current location, and WhatsApp visibility are all **off by default** and controlled by individual toggles.
- **Cloudflare R2 Image Uploads:** Images are compressed client-side (max `1080px` width, `0.7` JPEG quality via `expo-image-manipulator`) and uploaded to Cloudflare R2 via a Cloudflare Worker (with Supabase Storage fallback).
- **Push Notifications & Admin Alerts:**
  - **Chat Push Notifications:** Expo Push Notifications sent via Supabase Edge Function (`notify-chat`) on new messages.
  - **User Report Email Alerts:** Reporting a suspicious user saves to `user_reports` and emails the admin via Resend (`notify-report` Edge Function).
- **OTA Updates:** Built-in `expo-updates` check on launch with an **Update Now** modal card.

---

## 🛠 Tech Stack

- **Frontend:** React Native, Expo SDK 58, TypeScript
- **Backend & Auth:** Supabase (PostgreSQL, Row Level Security, Auth, Realtime, Edge Functions, Database Webhooks)
- **Image Storage:** Cloudflare R2 + Cloudflare Worker (`expo-image-manipulator` compression)
- **Notifications:** Expo Push Notifications (`expo-notifications`) + Resend (admin report emails)
- **Builds & OTA:** EAS Build & EAS Update

---

## 📁 Project Structure

```text
peerCart/
├── App.tsx                          # Root navigator, BackHandler, Auth gate, OTA Update modal
├── app.json                         # Expo config (scheme: peercart, adaptiveIcon, plugins)
├── eas.json                         # EAS Build profiles (development, preview, production)
├── .env.example                     # Template for public environment variables
├── assets/                          # App icons, PeerCart logo, chat & WhatsApp PNG icons
├── src/
│   ├── components/
│   │   ├── BottomNavBar.tsx         # Persistent bottom tab bar (Explore, Categories, Sell, Saved, Profile)
│   │   └── Skeleton.tsx             # Animated loading skeletons
│   ├── constants/
│   │   └── indianColleges.ts        # 115+ Indian colleges (IITs, NITs, IIITs, state & private)
│   ├── context/
│   │   ├── AuthContext.tsx          # Supabase session, profile state, push token registration
│   │   └── ToastContext.tsx         # Global toast notifications
│   ├── lib/
│   │   ├── cache.ts                 # In-memory SWR cache for instant screen revisits
│   │   ├── notifications.ts         # Expo Push permission & token registration
│   │   ├── r2Upload.ts              # Image compression + Cloudflare R2 / Supabase upload
│   │   └── supabase.ts              # Supabase client initialization
│   ├── screens/
│   │   ├── AuthScreen.tsx           # Welcome landing screen + Email/Password & Email OTP auth
│   │   ├── HomeScreen.tsx           # Explore feed (20 items), Wanted carousel, Search & Filters
│   │   ├── AllListingsScreen.tsx    # Infinite-scroll catalog with Price & College search filters
│   │   ├── CategoriesScreen.tsx     # 13 category cards
│   │   ├── CategoryProductsScreen.tsx # Category-filtered product grid
│   │   ├── ProductDetailScreen.tsx  # Item details, listed date, 2-col college items, Chat & WhatsApp
│   │   ├── CreateListingScreen.tsx  # List new item (max 2 compressed images, 13 categories)
│   │   ├── ConversationsListScreen.tsx # Chat inbox
│   │   ├── ChatScreen.tsx           # Realtime chat, offers, date pills, peer profile link
│   │   ├── WantedRequestsScreen.tsx # Full Wanted Requests board with Category, College & Urgency filters
│   │   ├── ProfileDetailsScreen.tsx # User profile, Edit Item, Mark Sold, Privacy & WhatsApp toggles
│   │   ├── ProfileSetupScreen.tsx   # Onboarding with college dropdown (local + Hipolabs API)
│   │   └── PublicProfileScreen.tsx  # Read-only peer profile respecting privacy toggles + Report User
│   ├── theme/
│   │   └── index.ts                 # Lexend & Manrope typography + color tokens
│   └── types/
│       └── database.ts              # TypeScript interfaces for Profile, Listing, ProductRequest, etc.
└── supabase/
    ├── functions/
    │   ├── notify-chat/index.ts     # Edge Function: Expo Push on new chat message
    │   └── notify-report/index.ts   # Edge Function: Resend email to admin on user report
    └── migrations/                  # PostgreSQL schema, RLS policies & constraints
```

---

## 🔒 Security & Privacy

- **Row Level Security (RLS):** Enabled on all Supabase tables (`profiles`, `listings`, `conversations`, `messages`, `saved_listings`, `product_requests`, `user_reports`).
- **No Secret Keys in Client:** Only `EXPO_PUBLIC_*` keys are bundled into the app. Server secrets (`RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) live strictly in Supabase Edge Functions.
- **Privacy by Default:** `show_email`, `show_phone`, `show_location`, and `allow_whatsapp` all default to `false`.
- **Push Token Hygiene:** `push_token` is cleared (`null`) on sign-out.

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your public keys:
```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_R2_UPLOAD_URL=your_cloudflare_worker_url
EXPO_PUBLIC_R2_PUBLIC_URL=your_r2_public_bucket_url
```

### 3. Run Locally
```bash
npx expo start
```

### 4. Build Android APK (EAS)
```bash
npx eas-cli@latest build --platform android --profile preview
```

### 5. Push OTA Updates
```bash
npx eas-cli@latest update --branch preview --message "Your update message"
```
