-- ==============================================================================
-- BOUNDLESS MIGRATION 003: Production Couple-Scoped RLS & Rate-Limited RPC (Idempotent)
-- Apply AFTER 001_sync_existing_gaps.sql and 002_games_and_engagement.sql
-- when moving to locked-down production auth.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.pairing_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    attempted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pairing_attempts_user_time
    ON public.pairing_attempts(user_id, attempted_at DESC);

ALTER TABLE public.pairing_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Deny direct access pairing_attempts" ON public.pairing_attempts;
CREATE POLICY "Deny direct access pairing_attempts"
    ON public.pairing_attempts FOR ALL USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.users
  WHERE id = auth.uid()
     OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  LIMIT 1;
$$;

DROP FUNCTION IF EXISTS public.pair_with_code(TEXT);
CREATE OR REPLACE FUNCTION public.pair_with_code(target_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me public.users;
  v_partner public.users;
  v_recent_attempts INT;
  v_clean TEXT;
  v_dash TEXT;
BEGIN
  SELECT * INTO v_me FROM public.users
  WHERE id = public.current_app_user_id()
  FOR UPDATE;

  IF v_me.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'User profile not found.');
  END IF;

  SELECT COUNT(*) INTO v_recent_attempts
  FROM public.pairing_attempts
  WHERE user_id = v_me.id
    AND attempted_at > NOW() - INTERVAL '15 minutes';

  IF v_recent_attempts >= 5 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Too many pairing attempts. Wait 15 minutes before trying again.'
    );
  END IF;

  INSERT INTO public.pairing_attempts(user_id) VALUES (v_me.id);

  IF v_me.partner_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'You are already linked with a partner. Unlink in Settings first.'
    );
  END IF;

  v_clean := upper(regexp_replace(coalesce(target_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_dash := CASE WHEN length(v_clean) = 8 THEN substr(v_clean, 1, 4) || '-' || substr(v_clean, 5, 4) ELSE v_clean END;

  SELECT * INTO v_partner FROM public.users
  WHERE pairing_code IN (upper(trim(target_code)), v_clean, v_dash)
  LIMIT 1
  FOR UPDATE;

  IF v_partner.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Invalid pairing code. Double-check with your partner.'
    );
  END IF;

  IF v_partner.id = v_me.id THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'You cannot pair with your own code.'
    );
  END IF;

  IF v_partner.partner_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'This account is already linked with another partner.'
    );
  END IF;

  IF v_partner.pairing_code_expires_at IS NOT NULL AND v_partner.pairing_code_expires_at < NOW() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'This pairing code has expired. Ask your partner to generate a fresh code.'
    );
  END IF;

  UPDATE public.users
  SET partner_id = v_me.id,
      partner_name = v_me.name,
      pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
      pairing_code_expires_at = NOW() + INTERVAL '24 hours'
  WHERE id = v_partner.id
  RETURNING * INTO v_partner;

  UPDATE public.users
  SET partner_id = v_partner.id,
      partner_name = v_partner.name,
      pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
      pairing_code_expires_at = NOW() + INTERVAL '24 hours'
  WHERE id = v_me.id
  RETURNING * INTO v_me;

  INSERT INTO public.couples(user_one_id, user_two_id)
  VALUES (v_me.id, v_partner.id);

  RETURN jsonb_build_object(
    'ok', true,
    'me', to_jsonb(v_me),
    'partner', to_jsonb(v_partner)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.pair_with_code(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.unpair_couple()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me public.users;
BEGIN
  SELECT * INTO v_me FROM public.users
  WHERE id = public.current_app_user_id()
  FOR UPDATE;

  IF v_me.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'User profile not found.');
  END IF;

  IF v_me.partner_id IS NOT NULL THEN
    UPDATE public.users
    SET partner_id = NULL,
        partner_name = NULL,
        pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
        pairing_code_expires_at = NOW() + INTERVAL '24 hours'
    WHERE id = v_me.partner_id
      AND partner_id = v_me.id;
  END IF;

  UPDATE public.users
  SET partner_id = NULL,
      partner_name = NULL,
      pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
      pairing_code_expires_at = NOW() + INTERVAL '24 hours'
  WHERE id = v_me.id
  RETURNING * INTO v_me;

  RETURN jsonb_build_object('ok', true, 'me', to_jsonb(v_me));
END;
$$;

GRANT EXECUTE ON FUNCTION public.unpair_couple() TO authenticated;

-- Users
DROP POLICY IF EXISTS "Allow public all on users" ON public.users;
DROP POLICY IF EXISTS "Users select self or partner" ON public.users;
DROP POLICY IF EXISTS "Users insert own profile" ON public.users;
DROP POLICY IF EXISTS "Users update own profile" ON public.users;
CREATE POLICY "Users select self or partner" ON public.users
  FOR SELECT USING (
    id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );
CREATE POLICY "Users insert own profile" ON public.users
  FOR INSERT WITH CHECK (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
CREATE POLICY "Users update own profile" ON public.users
  FOR UPDATE USING (id = public.current_app_user_id());

-- Couples
DROP POLICY IF EXISTS "Allow public all on couples" ON public.couples;
DROP POLICY IF EXISTS "Couple couples access" ON public.couples;
CREATE POLICY "Couple couples access" ON public.couples
  FOR ALL USING (
    user_one_id = public.current_app_user_id()
    OR user_two_id = public.current_app_user_id()
  ) WITH CHECK (
    user_one_id = public.current_app_user_id()
    OR user_two_id = public.current_app_user_id()
  );

-- Messages
DROP POLICY IF EXISTS "Allow public all on messages" ON public.messages;
DROP POLICY IF EXISTS "Couple messages access" ON public.messages;
CREATE POLICY "Couple messages access" ON public.messages
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

-- Love Jar
DROP POLICY IF EXISTS "Allow public all on love_jar" ON public.love_jar;
DROP POLICY IF EXISTS "Couple love_jar access" ON public.love_jar;
CREATE POLICY "Couple love_jar access" ON public.love_jar
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

-- Pings
DROP POLICY IF EXISTS "Allow public all on pings" ON public.pings;
DROP POLICY IF EXISTS "Couple pings access" ON public.pings;
CREATE POLICY "Couple pings access" ON public.pings
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

-- Status Posts (both partners can view and toggle likes; only author can insert/delete)
DROP POLICY IF EXISTS "Allow public all on status_posts" ON public.status_posts;
DROP POLICY IF EXISTS "Couple status_posts access" ON public.status_posts;
DROP POLICY IF EXISTS "Couple status_posts select" ON public.status_posts;
DROP POLICY IF EXISTS "Couple status_posts insert" ON public.status_posts;
DROP POLICY IF EXISTS "Couple status_posts update" ON public.status_posts;
DROP POLICY IF EXISTS "Couple status_posts delete" ON public.status_posts;
CREATE POLICY "Couple status_posts select" ON public.status_posts
  FOR SELECT USING (
    user_id = public.current_app_user_id()
    OR user_id IN (SELECT partner_id FROM public.users WHERE id = public.current_app_user_id())
  );
CREATE POLICY "Couple status_posts insert" ON public.status_posts
  FOR INSERT WITH CHECK (user_id = public.current_app_user_id());
CREATE POLICY "Couple status_posts update" ON public.status_posts
  FOR UPDATE USING (
    user_id = public.current_app_user_id()
    OR user_id IN (SELECT partner_id FROM public.users WHERE id = public.current_app_user_id())
  );
CREATE POLICY "Couple status_posts delete" ON public.status_posts
  FOR DELETE USING (user_id = public.current_app_user_id());

-- Answers
DROP POLICY IF EXISTS "Allow public all on answers" ON public.answers;
DROP POLICY IF EXISTS "Couple answers access" ON public.answers;
CREATE POLICY "Couple answers access" ON public.answers
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (user_id = public.current_app_user_id());

-- Bucket List
DROP POLICY IF EXISTS "Allow public all on bucket_list" ON public.bucket_list;
DROP POLICY IF EXISTS "Couple bucket_list access" ON public.bucket_list;
CREATE POLICY "Couple bucket_list access" ON public.bucket_list
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );

-- Shared Album
DROP POLICY IF EXISTS "Allow public all on shared_album" ON public.shared_album;
DROP POLICY IF EXISTS "Couple shared_album access" ON public.shared_album;
CREATE POLICY "Couple shared_album access" ON public.shared_album
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );

-- Game Sessions
DROP POLICY IF EXISTS "Allow public all on game_sessions" ON public.game_sessions;
DROP POLICY IF EXISTS "Couple game_sessions access" ON public.game_sessions;
CREATE POLICY "Couple game_sessions access" ON public.game_sessions
  FOR ALL USING (
    created_by = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    created_by = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );

-- Daily Check-Ins
DROP POLICY IF EXISTS "Allow public all on daily_checkins" ON public.daily_checkins;
DROP POLICY IF EXISTS "Couple daily_checkins select" ON public.daily_checkins;
DROP POLICY IF EXISTS "Couple daily_checkins write" ON public.daily_checkins;
CREATE POLICY "Couple daily_checkins select" ON public.daily_checkins
  FOR SELECT USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
    OR user_id IN (SELECT partner_id FROM public.users WHERE id = public.current_app_user_id())
  );
CREATE POLICY "Couple daily_checkins write" ON public.daily_checkins
  FOR ALL USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- Couple Streaks
DROP POLICY IF EXISTS "Allow public all on couple_streaks" ON public.couple_streaks;
DROP POLICY IF EXISTS "Couple streaks access" ON public.couple_streaks;
CREATE POLICY "Couple streaks access" ON public.couple_streaks
  FOR ALL USING (
    user_one_id = public.current_app_user_id()
    OR user_two_id = public.current_app_user_id()
  ) WITH CHECK (
    user_one_id = public.current_app_user_id()
    OR user_two_id = public.current_app_user_id()
  );

-- Couple Countdowns
DROP POLICY IF EXISTS "Allow public all on couple_countdowns" ON public.couple_countdowns;
DROP POLICY IF EXISTS "Couple countdowns access" ON public.couple_countdowns;
CREATE POLICY "Couple countdowns access" ON public.couple_countdowns
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );

-- Notification Logs
DROP POLICY IF EXISTS "Allow public all on notification_logs" ON public.notification_logs;
DROP POLICY IF EXISTS "Couple notification_logs access" ON public.notification_logs;
CREATE POLICY "Couple notification_logs access" ON public.notification_logs
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );
