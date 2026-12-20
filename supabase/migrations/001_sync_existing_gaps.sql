-- ==============================================================================
-- BOUNDLESS MIGRATION 001: Sync Existing Live Schema Gaps (Idempotent)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Public Users missing columns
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

-- 2. Couples missing columns
ALTER TABLE public.couples ADD COLUMN IF NOT EXISTS safety_fingerprint TEXT;

-- 3. Love Jar missing columns
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Just Because';
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_sealed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS unlock_at TIMESTAMPTZ;
ALTER TABLE public.love_jar ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;

-- 4. Status Posts missing columns (persisted moment likes)
ALTER TABLE public.status_posts ADD COLUMN IF NOT EXISTS liked_by JSONB DEFAULT '[]'::jsonb;

-- 5. Shared Bucket List Table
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
DROP POLICY IF EXISTS "Allow public all on bucket_list" ON public.bucket_list;
CREATE POLICY "Allow public all on bucket_list" ON public.bucket_list FOR ALL USING (true) WITH CHECK (true);

-- 6. Shared Album Table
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
DROP POLICY IF EXISTS "Allow public all on shared_album" ON public.shared_album;
CREATE POLICY "Allow public all on shared_album" ON public.shared_album FOR ALL USING (true) WITH CHECK (true);

-- 7. App Config Table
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
DROP POLICY IF EXISTS "Public read app_config" ON public.app_config;
CREATE POLICY "Public read app_config" ON public.app_config FOR SELECT USING (true);

-- 8. Storage Buckets & Policies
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

-- 9. Idempotent Realtime Publication Registration
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.pings; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.love_jar; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.status_posts; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.answers; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.users; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.bucket_list; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_album; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.app_config; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
