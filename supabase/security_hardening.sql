-- ==============================================================================
-- BOUNDLESS: Phase 5 Production Security Hardening (RLS + Rate-Limited RPC)
-- Apply AFTER supabase/schema.sql when moving to locked-down production auth.
-- NOTE: Requires each user row's id or email to match auth.uid() / auth.jwt().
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

-- Helper: resolves current authenticated app user row (by id or email claim)
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.users
  WHERE id = auth.uid()
     OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  LIMIT 1;
$$;

-- Rate-limited, atomic one-time pairing RPC
CREATE OR REPLACE FUNCTION public.pair_with_code(target_code TEXT)
RETURNS public.users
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
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  SELECT COUNT(*) INTO v_recent_attempts
  FROM public.pairing_attempts
  WHERE user_id = v_me.id
    AND attempted_at > NOW() - INTERVAL '15 minutes';

  IF v_recent_attempts >= 5 THEN
    RAISE EXCEPTION 'Too many pairing attempts. Wait 15 minutes before trying again.';
  END IF;

  INSERT INTO public.pairing_attempts(user_id) VALUES (v_me.id);

  IF v_me.partner_id IS NOT NULL THEN
    RAISE EXCEPTION 'You are already linked with a partner. Unlink in Settings first.';
  END IF;

  v_clean := upper(regexp_replace(coalesce(target_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_dash := CASE WHEN length(v_clean) = 8 THEN substr(v_clean, 1, 4) || '-' || substr(v_clean, 5, 4) ELSE v_clean END;

  SELECT * INTO v_partner FROM public.users
  WHERE pairing_code IN (upper(trim(target_code)), v_clean, v_dash)
  LIMIT 1
  FOR UPDATE;

  IF v_partner.id IS NULL THEN
    RAISE EXCEPTION 'Invalid pairing code. Double-check with your partner.';
  END IF;

  IF v_partner.id = v_me.id THEN
    RAISE EXCEPTION 'You cannot pair with your own code.';
  END IF;

  IF v_partner.partner_id IS NOT NULL THEN
    RAISE EXCEPTION 'This account is already linked with another partner.';
  END IF;

  IF v_partner.pairing_code_expires_at IS NOT NULL AND v_partner.pairing_code_expires_at < NOW() THEN
    RAISE EXCEPTION 'This pairing code has expired. Ask your partner to generate a fresh code.';
  END IF;

  UPDATE public.users
  SET partner_id = v_me.id,
      partner_name = v_me.name,
      pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
      pairing_code_expires_at = NOW() + INTERVAL '24 hours'
  WHERE id = v_partner.id;

  UPDATE public.users
  SET partner_id = v_partner.id,
      partner_name = v_partner.name,
      pairing_code = substr(md5(random()::text || clock_timestamp()::text), 1, 8),
      pairing_code_expires_at = NOW() + INTERVAL '24 hours'
  WHERE id = v_me.id
  RETURNING * INTO v_me;

  INSERT INTO public.couples(user_one_id, user_two_id)
  VALUES (v_me.id, v_partner.id);

  RETURN v_me;
END;
$$;

-- Strict Couple-Scoped RLS Policies
DROP POLICY IF EXISTS "Allow public all on users" ON public.users;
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

DROP POLICY IF EXISTS "Allow public all on messages" ON public.messages;
CREATE POLICY "Couple messages access" ON public.messages
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

DROP POLICY IF EXISTS "Allow public all on love_jar" ON public.love_jar;
CREATE POLICY "Couple love_jar access" ON public.love_jar
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

DROP POLICY IF EXISTS "Allow public all on pings" ON public.pings;
CREATE POLICY "Couple pings access" ON public.pings
  FOR ALL USING (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  ) WITH CHECK (
    sender_id = public.current_app_user_id()
    OR receiver_id = public.current_app_user_id()
  );

DROP POLICY IF EXISTS "Allow public all on status_posts" ON public.status_posts;
CREATE POLICY "Couple status_posts access" ON public.status_posts
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR user_id IN (SELECT partner_id FROM public.users WHERE id = public.current_app_user_id())
  ) WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "Allow public all on answers" ON public.answers;
CREATE POLICY "Couple answers access" ON public.answers
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "Allow public all on bucket_list" ON public.bucket_list;
CREATE POLICY "Couple bucket_list access" ON public.bucket_list
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );

DROP POLICY IF EXISTS "Allow public all on shared_album" ON public.shared_album;
CREATE POLICY "Couple shared_album access" ON public.shared_album
  FOR ALL USING (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  ) WITH CHECK (
    user_id = public.current_app_user_id()
    OR partner_id = public.current_app_user_id()
  );
