-- ==============================================================================
-- BOUNDLESS: Supabase Database Schema (Full Idempotent Reference)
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
    anniversary_date TIMESTAMPTZ,
    last_seen_together_at TIMESTAMPTZ,
    mood TEXT,
    mood_updated_at TIMESTAMPTZ,
    need_today TEXT,
    love_language TEXT,
    public_key TEXT,
    pairing_code_expires_at TIMESTAMPTZ,
    expo_push_token TEXT,
    last_seen TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS expo_push_token TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS mood TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS mood_updated_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS need_today TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS love_language TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS public_key TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS pairing_code_expires_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS anniversary_date TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen_together_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_pairing_code ON public.users(pairing_code);
CREATE INDEX IF NOT EXISTS idx_users_partner_id ON public.users(partner_id);

-- 2. COUPLES TABLE
CREATE TABLE IF NOT EXISTS public.couples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_one_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    user_two_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    safety_fingerprint TEXT,
    paired_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.couples ADD COLUMN IF NOT EXISTS safety_fingerprint TEXT;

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
    liked_by JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.status_posts ADD COLUMN IF NOT EXISTS liked_by JSONB DEFAULT '[]'::jsonb;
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
    category TEXT DEFAULT 'Just Because',
    is_sealed BOOLEAN DEFAULT FALSE,
    unlock_at TIMESTAMPTZ,
    is_pinned BOOLEAN DEFAULT FALSE,
    opened_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Just Because';
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_sealed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS unlock_at TIMESTAMPTZ;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_love_jar_receiver ON public.love_jar(receiver_id);

-- 8. SHARED BUCKET LIST & SHARED ALBUM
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

-- 9. LIVE APP CONFIG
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

-- 10. COUPLE GAMES, ENGAGEMENT STREAKS, COUNTDOWNS & NOTIFICATION LOGS
CREATE TABLE IF NOT EXISTS public.game_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    couple_key TEXT NOT NULL,
    created_by UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    game_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    state JSONB NOT NULL DEFAULT '{}'::jsonb,
    current_turn_user_id UUID,
    winner_id UUID,
    round_number INT DEFAULT 1,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_couple_key ON public.game_sessions(couple_key, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.daily_checkins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    date_key TEXT NOT NULL,
    ritual_type TEXT NOT NULL,
    mood TEXT,
    need_today TEXT,
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, date_key, ritual_type)
);

CREATE INDEX IF NOT EXISTS idx_daily_checkins_date_pair ON public.daily_checkins(date_key, user_id, partner_id);

CREATE TABLE IF NOT EXISTS public.couple_streaks (
    couple_key TEXT PRIMARY KEY,
    user_one_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    user_two_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    current_streak INT DEFAULT 0,
    longest_streak INT DEFAULT 0,
    last_completed_date TEXT,
    grace_expires_at TIMESTAMPTZ,
    total_checkins INT DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.couple_countdowns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    target_date TIMESTAMPTZ NOT NULL,
    category TEXT DEFAULT 'Reunion',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_couple_countdowns_pair ON public.couple_countdowns(user_id, partner_id, target_date);

CREATE TABLE IF NOT EXISTS public.notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID,
    receiver_id UUID,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    data JSONB DEFAULT '{}'::jsonb,
    delivered BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- ENABLE SUPABASE REALTIME (Idempotent)
-- ==============================================================================
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.pings; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.love_jar; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.status_posts; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.answers; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.users; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.bucket_list; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_album; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.app_config; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.game_sessions; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_checkins; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_streaks; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_countdowns; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ==============================================================================
-- ROW LEVEL SECURITY (Base Permissive Policies - See security_hardening.sql)
-- ==============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.love_jar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bucket_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_album ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_streaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_countdowns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public all on users" ON public.users;
CREATE POLICY "Allow public all on users" ON public.users FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on couples" ON public.couples;
CREATE POLICY "Allow public all on couples" ON public.couples FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on pings" ON public.pings;
CREATE POLICY "Allow public all on pings" ON public.pings FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on status_posts" ON public.status_posts;
CREATE POLICY "Allow public all on status_posts" ON public.status_posts FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on answers" ON public.answers;
CREATE POLICY "Allow public all on answers" ON public.answers FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on messages" ON public.messages;
CREATE POLICY "Allow public all on messages" ON public.messages FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on love_jar" ON public.love_jar;
CREATE POLICY "Allow public all on love_jar" ON public.love_jar FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on bucket_list" ON public.bucket_list;
CREATE POLICY "Allow public all on bucket_list" ON public.bucket_list FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on shared_album" ON public.shared_album;
CREATE POLICY "Allow public all on shared_album" ON public.shared_album FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Public read app_config" ON public.app_config;
CREATE POLICY "Public read app_config" ON public.app_config FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow public all on game_sessions" ON public.game_sessions;
CREATE POLICY "Allow public all on game_sessions" ON public.game_sessions FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on daily_checkins" ON public.daily_checkins;
CREATE POLICY "Allow public all on daily_checkins" ON public.daily_checkins FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on couple_streaks" ON public.couple_streaks;
CREATE POLICY "Allow public all on couple_streaks" ON public.couple_streaks FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on couple_countdowns" ON public.couple_countdowns;
CREATE POLICY "Allow public all on couple_countdowns" ON public.couple_countdowns FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Allow public all on notification_logs" ON public.notification_logs;
CREATE POLICY "Allow public all on notification_logs" ON public.notification_logs FOR ALL USING (true) WITH CHECK (true);

-- ==============================================================================
-- STORAGE BUCKETS (avatars, photos, audio)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('avatars', 'avatars', true),
    ('photos', 'photos', true),
    ('audio', 'audio', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access avatars" ON storage.objects;
CREATE POLICY "Public Access avatars" ON storage.objects FOR ALL USING (bucket_id = 'avatars') WITH CHECK (bucket_id = 'avatars');
DROP POLICY IF EXISTS "Public Access photos" ON storage.objects;
CREATE POLICY "Public Access photos" ON storage.objects FOR ALL USING (bucket_id = 'photos') WITH CHECK (bucket_id = 'photos');
DROP POLICY IF EXISTS "Public Access audio" ON storage.objects;
CREATE POLICY "Public Access audio" ON storage.objects FOR ALL USING (bucket_id = 'audio') WITH CHECK (bucket_id = 'audio');
