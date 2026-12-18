-- ==============================================================================
-- BOUNDLESS: Supabase Database Schema
-- Run this entire script in the Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USERS TABLE
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    pairing_code TEXT UNIQUE NOT NULL,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    partner_name TEXT,
    timezone TEXT DEFAULT 'UTC',
    home_city TEXT,
    avatar_url TEXT,
    reunion_date TIMESTAMPTZ,
    expo_push_token TEXT,
    last_seen TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS expo_push_token TEXT;

CREATE INDEX IF NOT EXISTS idx_users_pairing_code ON public.users(pairing_code);
CREATE INDEX IF NOT EXISTS idx_users_partner_id ON public.users(partner_id);

-- 2. COUPLES TABLE
CREATE TABLE IF NOT EXISTS public.couples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_one_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    user_two_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    paired_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. MISS YOU PINGS TABLE
CREATE TABLE IF NOT EXISTS public.pings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    receiver_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pings_receiver_id ON public.pings(receiver_id);

-- 4. PARTNER STATUS POSTS
CREATE TABLE IF NOT EXISTS public.status_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    text TEXT,
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_posts_user_id ON public.status_posts(user_id);

-- 5. DAILY QUESTIONS & ANSWERS
CREATE TABLE IF NOT EXISTS public.questions (
    id SERIAL PRIMARY KEY,
    question_text TEXT NOT NULL,
    category TEXT DEFAULT 'general'
);

CREATE TABLE IF NOT EXISTS public.answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id INT,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    date_key TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_answers_date_user ON public.answers(date_key, user_id);

-- 6. CHAT MESSAGES (REALTIME)
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    receiver_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    text TEXT,
    audio_url TEXT,
    audio_duration INT DEFAULT 0,
    image_url TEXT,
    reactions JSONB DEFAULT '[]'::jsonb,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_pair ON public.messages(sender_id, receiver_id);

-- 7. LOVE JAR NOTES
CREATE TABLE IF NOT EXISTS public.love_jar (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    receiver_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    opened_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_love_jar_receiver ON public.love_jar(receiver_id);

-- ==============================================================================
-- ENABLE SUPABASE REALTIME
-- ==============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.love_jar;
ALTER PUBLICATION supabase_realtime ADD TABLE public.status_posts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.answers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;

-- ==============================================================================
-- ROW LEVEL SECURITY (Permissive for Client Operations)
-- ==============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.love_jar ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public all on users" ON public.users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on couples" ON public.couples FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on pings" ON public.pings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on status_posts" ON public.status_posts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on answers" ON public.answers FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on messages" ON public.messages FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public all on love_jar" ON public.love_jar FOR ALL USING (true) WITH CHECK (true);

-- ==============================================================================
-- STORAGE BUCKETS (avatars, photos, audio)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES 
    ('avatars', 'avatars', true),
    ('photos', 'photos', true),
    ('audio', 'audio', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public Access avatars" ON storage.objects FOR ALL USING (bucket_id = 'avatars') WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Public Access photos" ON storage.objects FOR ALL USING (bucket_id = 'photos') WITH CHECK (bucket_id = 'photos');
CREATE POLICY "Public Access audio" ON storage.objects FOR ALL USING (bucket_id = 'audio') WITH CHECK (bucket_id = 'audio');

-- ==============================================================================
-- MIGRATIONS: MOODS & LOVE JAR CATEGORIES / SEALED ENVELOPES
-- ==============================================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS mood TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS mood_updated_at TIMESTAMPTZ;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Just Because';
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_sealed BOOLEAN DEFAULT FALSE;

-- ==============================================================================
-- MIGRATIONS: CRYPTO PAIRING & END-TO-END ENCRYPTION KEYS
-- ==============================================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS public_key TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pairing_code_expires_at TIMESTAMPTZ;
ALTER TABLE public.couples ADD COLUMN IF NOT EXISTS safety_fingerprint TEXT;

-- ==============================================================================
-- MIGRATIONS: MILESTONE A (DAYS TOGETHER & LAST SEEN TOGETHER)
-- ==============================================================================
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS anniversary_date TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen_together_at TIMESTAMPTZ;

-- ==============================================================================
-- MIGRATIONS: PHASE 2 & PHASE 3 (TIME-LOCKED LETTERS, BUCKET LIST, SHARED ALBUM)
-- ==============================================================================
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS unlock_at TIMESTAMPTZ;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.bucket_list (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    category TEXT DEFAULT 'When we reunite',
    completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bucket_list_pair ON public.bucket_list(user_id, partner_id);
ALTER TABLE public.bucket_list ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public all on bucket_list" ON public.bucket_list FOR ALL USING (true) WITH CHECK (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.bucket_list;

CREATE TABLE IF NOT EXISTS public.shared_album (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    image_url TEXT NOT NULL,
    caption TEXT,
    location TEXT,
    collection TEXT DEFAULT 'Together',
    taken_at TIMESTAMPTZ DEFAULT NOW(),
    is_favorite BOOLEAN DEFAULT FALSE,
    in_yearbook BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shared_album_pair ON public.shared_album(user_id, partner_id);
ALTER TABLE public.shared_album ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public all on shared_album" ON public.shared_album FOR ALL USING (true) WITH CHECK (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_album;

-- ==============================================================================
-- MIGRATIONS: LIVE APP CONFIG (MAINTENANCE MODE & REAL-TIME UPDATES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.app_config (
    id TEXT PRIMARY KEY DEFAULT 'global',
    latest_version TEXT DEFAULT '1.5.0',
    version_code INT DEFAULT 6,
    maintenance_mode BOOLEAN DEFAULT FALSE,
    maintenance_title TEXT DEFAULT 'Updating Boundless',
    maintenance_message TEXT DEFAULT 'A fresh Boundless release is being published right now. Your space will return momentarily.',
    apk_download_url TEXT,
    release_notes JSONB DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.app_config (id, latest_version, version_code, maintenance_mode)
VALUES ('global', '1.5.0', 6, FALSE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read app_config" ON public.app_config FOR SELECT USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_config;
