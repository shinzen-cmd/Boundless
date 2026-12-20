-- ==============================================================================
-- BOUNDLESS MIGRATION 002: Interactive Couple Games & Daily Engagement (Idempotent)
-- ==============================================================================

-- 1. Interactive Couple Game Sessions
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

CREATE INDEX IF NOT EXISTS idx_game_sessions_couple_key
    ON public.game_sessions(couple_key, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_sessions_players
    ON public.game_sessions(created_by, partner_id);

ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on game_sessions" ON public.game_sessions;
CREATE POLICY "Allow public all on game_sessions"
    ON public.game_sessions FOR ALL USING (true) WITH CHECK (true);

-- 2. Daily Check-Ins & Rituals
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

CREATE INDEX IF NOT EXISTS idx_daily_checkins_date_pair
    ON public.daily_checkins(date_key, user_id, partner_id);

ALTER TABLE public.daily_checkins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on daily_checkins" ON public.daily_checkins;
CREATE POLICY "Allow public all on daily_checkins"
    ON public.daily_checkins FOR ALL USING (true) WITH CHECK (true);

-- 3. Couple Connection Streaks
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

ALTER TABLE public.couple_streaks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on couple_streaks" ON public.couple_streaks;
CREATE POLICY "Allow public all on couple_streaks"
    ON public.couple_streaks FOR ALL USING (true) WITH CHECK (true);

-- 4. Shared Couple Countdowns
CREATE TABLE IF NOT EXISTS public.couple_countdowns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    target_date TIMESTAMPTZ NOT NULL,
    category TEXT DEFAULT 'Reunion',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_couple_countdowns_pair
    ON public.couple_countdowns(user_id, partner_id, target_date);

ALTER TABLE public.couple_countdowns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on couple_countdowns" ON public.couple_countdowns;
CREATE POLICY "Allow public all on couple_countdowns"
    ON public.couple_countdowns FOR ALL USING (true) WITH CHECK (true);

-- 5. Notification Dispatch Audit Logs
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

CREATE INDEX IF NOT EXISTS idx_notification_logs_receiver
    ON public.notification_logs(receiver_id, created_at DESC);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public all on notification_logs" ON public.notification_logs;
CREATE POLICY "Allow public all on notification_logs"
    ON public.notification_logs FOR ALL USING (true) WITH CHECK (true);

-- 6. Idempotent Realtime Publication Registration
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.game_sessions; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_checkins; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_streaks; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.couple_countdowns; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
