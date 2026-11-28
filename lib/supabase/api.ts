import { supabase } from './client';
import * as FileSystem from 'expo-file-system/legacy';
import { sendNotificationToPartner } from '../notifications';
import {
  computeSafetyNumber,
  decryptE2E,
  deriveSharedSecret,
  encryptE2E,
  generateSecureLinkCode,
  isEncryptedPayload,
  normalizeLinkCode,
} from '../encryption/e2e';
import {
  getOrCreateIdentityKeyPair,
  getStoredIdentityKeyPair,
} from '../encryption/storage';

const PAIRING_CODE_TTL_MS = 24 * 60 * 60 * 1000;

function getNextCodeExpiry(): string {
  return new Date(Date.now() + PAIRING_CODE_TTL_MS).toISOString();
}

export function formatSupabaseError(err: any): string {
  const raw = String(err?.message || err || '').trim();
  const lower = raw.toLowerCase();

  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider')
  ) {
    return 'Google Sign-In is currently unavailable. Please try email sign-in.';
  }
  if (
    lower.includes('access_denied') ||
    lower.includes('cancelled') ||
    lower.includes('canceled')
  ) {
    return 'Sign-in was cancelled.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('for security purposes') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('429')
  ) {
    return 'Please wait a moment before requesting another code.';
  }
  if (
    lower.includes('token has expired') ||
    lower.includes('otp_expired') ||
    lower.includes('invalid token') ||
    lower.includes('invalid_otp') ||
    lower.includes('expired or invalid') ||
    lower.includes('verification code')
  ) {
    return 'That code is invalid or expired. Request a fresh one and try again.';
  }
  if (
    lower.includes('error sending') ||
    lower.includes('smtp') ||
    lower.includes('unexpected_failure') ||
    lower.includes('mail')
  ) {
    return 'We could not deliver the verification email right now. Check your address or try Continue with Google.';
  }
  if (
    lower.includes('invalid email') ||
    lower.includes('unable to validate email')
  ) {
    return 'Please enter a valid email address.';
  }
  if (
    lower.includes('already registered') ||
    lower.includes('duplicate key') ||
    lower.includes('23505')
  ) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('42501') ||
    lower.includes('jwt') ||
    lower.includes('unauthorized') ||
    lower.includes('401')
  ) {
    return 'Your session expired. Please sign in again to continue.';
  }
  if (
    lower.includes('pgrst116') ||
    lower.includes('multiple (or no) rows')
  ) {
    return 'We could not find that record right now. Please refresh and try again.';
  }
  if (
    lower.includes('does not exist') ||
    lower.includes('42p01') ||
    lower.includes('42703') ||
    lower.includes('schema cache')
  ) {
    return 'This feature is still syncing on your server. Please update your database schema.';
  }
  if (
    lower.includes('bucket not found') ||
    lower.includes('payload too large') ||
    lower.includes('413') ||
    lower.includes('storage')
  ) {
    return 'Could not upload that photo. Try a smaller image and check your connection.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network request failed') ||
    lower.includes('unable to resolve host') ||
    lower.includes('enotfound') ||
    lower.includes('getaddrinfo') ||
    lower.includes('network error') ||
    lower.includes('fetch failed') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return 'Could not reach Boundless right now. Check your internet connection and try again.';
  }

  const cleaned = raw
    .replace(/^(AuthApiError|PostgrestError|StorageApiError|FunctionsHttpError|Error):\s*/i, '')
    .trim();

  if (
    !cleaned ||
    cleaned.length > 140 ||
    cleaned.startsWith('{') ||
    cleaned.includes('SQL') ||
    cleaned.includes('PGRST')
  ) {
    return 'Something went wrong. Please try again.';
  }

  return cleaned;
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  pairing_code: string;
  pairing_code_expires_at?: string | null;
  partner_id?: string | null;
  partner_name?: string | null;
  partner_avatar?: string | null;
  partner_timezone?: string | null;
  partner_home_city?: string | null;
  partner_last_seen?: string | null;
  partner_mood?: string | null;
  partner_public_key?: string | null;
  public_key?: string | null;
  link_broken?: boolean;
  timezone?: string;
  home_city?: string;
  avatar_url?: string;
  reunion_date?: string | null;
  anniversary_date?: string | null;
  last_seen_together_at?: string | null;
  mood?: string | null;
  mood_updated_at?: string | null;
  expo_push_token?: string | null;
  last_seen?: string;
  created_at?: string;
}

// ─── CRYPTO IDENTITY & KEY EXCHANGE HELPERS ──────────────────────────────────

export async function ensureUserIdentityKey(userId: string) {
  const pair = await getOrCreateIdentityKeyPair(userId);
  try {
    await supabase
      .from('users')
      .update({ public_key: pair.publicKey })
      .eq('id', userId);
  } catch {
    // Gracefully skip DB write if public_key column has not been migrated yet
  }
  return pair;
}

async function getPartnerPublicKey(partnerId: string): Promise<string | null> {
  if (!partnerId) return null;
  try {
    const { data, error } = await supabase
      .from('users')
      .select('public_key')
      .eq('id', partnerId)
      .maybeSingle();
    if (error || !data) return null;
    return data.public_key || null;
  } catch {
    return null;
  }
}

export async function getCoupleSharedSecret(
  userId: string,
  partnerPublicKey?: string | null,
  partnerId?: string | null
): Promise<Uint8Array | null> {
  if (!userId || userId === 'demo-user-1') return null;

  const resolvedPartnerPub =
    partnerPublicKey || (partnerId ? await getPartnerPublicKey(partnerId) : null);
  if (!resolvedPartnerPub) return null;

  const myPair =
    (await getStoredIdentityKeyPair(userId)) ||
    (await ensureUserIdentityKey(userId));

  try {
    return deriveSharedSecret(myPair.secretKey, resolvedPartnerPub);
  } catch {
    return null;
  }
}

// ─── AUTH: REGISTER, LOGIN & EMAIL OTP ───────────────────────────────────────
export async function apiSendOtp(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: {
      shouldCreateUser: true,
    },
  });
  if (error) {
    throw new Error(error.message || 'Failed to send verification code');
  }
}

export async function apiVerifyOtp(
  email: string,
  token: string,
  name?: string
): Promise<AppUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();

  const { data: authData, error: authError } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  });

  if (authError || !authData.user) {
    throw new Error(
      authError?.message || 'Invalid or expired 6-digit verification code'
    );
  }

  const { data: existingUser } = await supabase
    .from('users')
    .select('*')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existingUser) {
    if (name && name.trim() && (!existingUser.name || existingUser.name === 'User')) {
      await supabase
        .from('users')
        .update({ name: name.trim() })
        .eq('id', existingUser.id);
    }
    await ensureUserIdentityKey(existingUser.id);
    return await apiGetMe(existingUser.id);
  }

  return await apiRegister(name || cleanEmail.split('@')[0], cleanEmail);
}

export async function apiRegister(
  name: string,
  email: string,
  timezone?: string
): Promise<AppUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const { data: existingUser } = await supabase
    .from('users')
    .select('*')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existingUser) {
    await ensureUserIdentityKey(existingUser.id);
    try {
      return await apiGetMe(existingUser.id);
    } catch {
      return existingUser as AppUser;
    }
  }

  const pairing_code = generateSecureLinkCode();
  const pairing_code_expires_at = getNextCodeExpiry();

  let insertRes = await supabase
    .from('users')
    .insert([
      {
        name: cleanName,
        email: cleanEmail,
        pairing_code,
        pairing_code_expires_at,
        timezone: tz,
        last_seen: new Date().toISOString(),
      },
    ])
    .select()
    .single();

  if (insertRes.error) {
    insertRes = await supabase
      .from('users')
      .insert([
        {
          name: cleanName,
          email: cleanEmail,
          pairing_code,
          timezone: tz,
          last_seen: new Date().toISOString(),
        },
      ])
      .select()
      .single();
  }

  if (insertRes.error || !insertRes.data) {
    throw new Error(insertRes.error?.message || 'Failed to register account');
  }

  await ensureUserIdentityKey(insertRes.data.id);
  return await apiGetMe(insertRes.data.id);
}

// ─── AUTH: HARDENED ATOMIC PAIRING & KEY EXCHANGE ────────────────────────────

export async function apiRotatePairingCode(
  userId: string
): Promise<{ pairing_code: string; pairing_code_expires_at: string }> {
  const pairing_code = generateSecureLinkCode();
  const pairing_code_expires_at = getNextCodeExpiry();

  const res = await supabase
    .from('users')
    .update({ pairing_code, pairing_code_expires_at })
    .eq('id', userId)
    .select('pairing_code, pairing_code_expires_at')
    .single();

  if (res.error) {
    const fallback = await supabase
      .from('users')
      .update({ pairing_code })
      .eq('id', userId)
      .select('pairing_code')
      .single();

    if (fallback.error || !fallback.data) {
      throw new Error(formatSupabaseError(fallback.error));
    }
    return {
      pairing_code: fallback.data.pairing_code,
      pairing_code_expires_at,
    };
  }

  return {
    pairing_code: res.data.pairing_code,
    pairing_code_expires_at:
      res.data.pairing_code_expires_at || pairing_code_expires_at,
  };
}

export async function apiPair(
  userId: string,
  rawCode: string
): Promise<AppUser> {
  const cleanNormalized = normalizeLinkCode(rawCode);
  if (!cleanNormalized || cleanNormalized.length < 4) {
    throw new Error('Enter a valid pairing code.');
  }

  // Try hardened server-side rate-limited RPC first if deployed
  try {
    const rpcRes = await supabase.rpc('pair_with_code', {
      target_code: rawCode.trim().toUpperCase(),
    });
    if (!rpcRes.error && rpcRes.data) {
      await ensureUserIdentityKey(userId);
      return await apiGetMe(userId);
    }
    const rpcMsg = String(rpcRes.error?.message || '').toLowerCase();
    if (
      rpcRes.error &&
      !rpcMsg.includes('could not find the function') &&
      !rpcMsg.includes('does not exist')
    ) {
      throw new Error(rpcRes.error.message);
    }
  } catch (rpcErr: any) {
    const msg = String(rpcErr?.message || '').toLowerCase();
    if (
      msg.includes('too many') ||
      msg.includes('expired') ||
      msg.includes('already linked') ||
      msg.includes('cannot pair') ||
      msg.includes('invalid pairing')
    ) {
      throw rpcErr;
    }
  }

  const candidateCodes = new Set<string>([
    rawCode.trim().toUpperCase(),
    cleanNormalized,
  ]);
  if (cleanNormalized.length === 8) {
    candidateCodes.add(
      `${cleanNormalized.slice(0, 4)}-${cleanNormalized.slice(4, 8)}`
    );
  }

  // 1. Lookup partner by candidate code variants
  const { data: partners, error: partnerErr } = await supabase
    .from('users')
    .select('*')
    .in('pairing_code', Array.from(candidateCodes))
    .limit(2);

  const partner = partners?.[0];
  if (partnerErr || !partner) {
    throw new Error('Invalid pairing code. Double-check with your partner.');
  }

  if (partner.id === userId) {
    throw new Error('You cannot pair with your own code.');
  }

  if (
    partner.pairing_code_expires_at &&
    new Date(partner.pairing_code_expires_at).getTime() < Date.now()
  ) {
    throw new Error(
      'This pairing code has expired. Ask your partner to generate a fresh code.'
    );
  }

  // 2. Verify neither user is already paired
  const { data: me, error: meErr } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (meErr || !me) {
    throw new Error('User profile not found.');
  }

  if (me.partner_id) {
    throw new Error(
      'You are already linked with a partner. Unlink in Settings first.'
    );
  }

  if (partner.partner_id) {
    throw new Error('This account is already linked with another partner.');
  }

  // 3. Ensure E2EE identity keys and compute Safety Number fingerprint
  const myKeyPair = await ensureUserIdentityKey(userId);
  const partnerPubKey = partner.public_key || null;
  const safetyFingerprint = partnerPubKey
    ? computeSafetyNumber(myKeyPair.publicKey, partnerPubKey)
    : null;

  // 4. Atomically claim partner row (fails safely if claimed concurrently)
  const burnedPartnerCode = generateSecureLinkCode();
  const nextExpiry = getNextCodeExpiry();

  let claimRes = await supabase
    .from('users')
    .update({
      partner_id: userId,
      partner_name: me.name || 'Partner',
      pairing_code: burnedPartnerCode,
      pairing_code_expires_at: nextExpiry,
    })
    .eq('id', partner.id)
    .is('partner_id', null)
    .select()
    .maybeSingle();

  if (claimRes.error) {
    claimRes = await supabase
      .from('users')
      .update({
        partner_id: userId,
        partner_name: me.name || 'Partner',
        pairing_code: burnedPartnerCode,
      })
      .eq('id', partner.id)
      .is('partner_id', null)
      .select()
      .maybeSingle();
  }

  if (claimRes.error || !claimRes.data) {
    throw new Error('This pairing code was just claimed or is no longer available.');
  }

  // 5. Complete my link and burn my pairing code as well (one-time-use)
  const burnedMyCode = generateSecureLinkCode();
  let selfUpdate = await supabase
    .from('users')
    .update({
      partner_id: partner.id,
      partner_name: partner.name || 'Partner',
      pairing_code: burnedMyCode,
      pairing_code_expires_at: nextExpiry,
      public_key: myKeyPair.publicKey,
    })
    .eq('id', userId);

  if (selfUpdate.error) {
    selfUpdate = await supabase
      .from('users')
      .update({
        partner_id: partner.id,
        partner_name: partner.name || 'Partner',
        pairing_code: burnedMyCode,
      })
      .eq('id', userId);
  }

  if (selfUpdate.error) {
    throw new Error(formatSupabaseError(selfUpdate.error));
  }

  // 6. Record couple entry with cryptographic Safety Number if available
  const couplePayload: Record<string, any> = {
    user_one_id: userId,
    user_two_id: partner.id,
  };
  if (safetyFingerprint) {
    couplePayload.safety_fingerprint = safetyFingerprint;
  }

  const coupleInsert = await supabase.from('couples').insert([couplePayload]);
  if (coupleInsert.error && safetyFingerprint) {
    await supabase
      .from('couples')
      .insert([{ user_one_id: userId, user_two_id: partner.id }]);
  }

  return await apiGetMe(userId);
}

export async function apiUnpair(userId: string): Promise<AppUser> {
  const { data: me } = await supabase
    .from('users')
    .select('id, partner_id')
    .eq('id', userId)
    .single();

  if (me?.partner_id) {
    const newPartnerCode = generateSecureLinkCode();
    await supabase
      .from('users')
      .update({
        partner_id: null,
        partner_name: null,
        pairing_code: newPartnerCode,
      })
      .eq('id', me.partner_id)
      .eq('partner_id', userId);
  }

  const newMyCode = generateSecureLinkCode();
  await supabase
    .from('users')
    .update({
      partner_id: null,
      partner_name: null,
      pairing_code: newMyCode,
    })
    .eq('id', userId);

  return await apiGetMe(userId);
}

// ─── USER PROFILE ─────────────────────────────────────────────────────────────
export async function apiGetMe(userId: string): Promise<AppUser> {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'User not found');
  }

  // Ensure local keypair exists and public_key is synced
  try {
    const keyPair = await getOrCreateIdentityKeyPair(userId);
    if (!data.public_key || data.public_key !== keyPair.publicKey) {
      data.public_key = keyPair.publicKey;
      supabase
        .from('users')
        .update({ public_key: keyPair.publicKey })
        .eq('id', userId)
        .then(() => {}, () => {});
    }
  } catch {
    // ignore storage errors
  }

  if (data.partner_id) {
    let partner: any = null;
    const { data: fullPartner, error: partnerErr } = await supabase
      .from('users')
      .select(
        'name, avatar_url, timezone, home_city, last_seen, mood, public_key, partner_id'
      )
      .eq('id', data.partner_id)
      .single();

    if (!partnerErr && fullPartner) {
      partner = fullPartner;
    } else {
      const { data: basePartner } = await supabase
        .from('users')
        .select('name, avatar_url, timezone, home_city, last_seen, partner_id')
        .eq('id', data.partner_id)
        .single();
      partner = basePartner;
    }

    if (partner) {
      data.partner_name = partner.name;
      data.partner_avatar = partner.avatar_url;
      data.partner_timezone = partner.timezone;
      data.partner_home_city = partner.home_city;
      data.partner_last_seen = partner.last_seen;
      data.partner_mood = partner.mood || null;
      data.partner_public_key = partner.public_key || null;
      data.link_broken = Boolean(
        partner.partner_id && partner.partner_id !== userId
      );
    }
  }

  return data as AppUser;
}

export async function apiUpdateProfile(
  userId: string,
  updates: Partial<AppUser>
): Promise<AppUser> {
  let res = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();

  if (
    res.error &&
    ('anniversary_date' in updates || 'last_seen_together_at' in updates)
  ) {
    const safeUpdates: Record<string, any> = { ...updates };
    delete safeUpdates.anniversary_date;
    delete safeUpdates.last_seen_together_at;
    res = await supabase
      .from('users')
      .update(safeUpdates)
      .eq('id', userId)
      .select()
      .single();
  }

  if (res.error || !res.data) throw new Error(formatSupabaseError(res.error));
  const data = res.data;

  // Sync shared couple dates to paired partner automatically
  const partnerSync: Record<string, any> = {};
  if ('reunion_date' in updates) {
    partnerSync.reunion_date = updates.reunion_date ?? null;
  }
  if ('anniversary_date' in updates) {
    partnerSync.anniversary_date = updates.anniversary_date ?? null;
  }
  if ('last_seen_together_at' in updates) {
    partnerSync.last_seen_together_at = updates.last_seen_together_at ?? null;
  }

  if (Object.keys(partnerSync).length > 0 && data?.partner_id) {
    try {
      await supabase
        .from('users')
        .update(partnerSync)
        .eq('id', data.partner_id);
    } catch {
      // ignore partner sync errors
    }
  }

  return {
    ...data,
    ...('anniversary_date' in updates
      ? { anniversary_date: updates.anniversary_date ?? null }
      : {}),
    ...('last_seen_together_at' in updates
      ? { last_seen_together_at: updates.last_seen_together_at ?? null }
      : {}),
  } as AppUser;
}

export async function apiUpdateMood(
  userId: string,
  mood: string,
  partnerId?: string,
  senderName?: string
): Promise<void> {
  try {
    await supabase
      .from('users')
      .update({ mood, mood_updated_at: new Date().toISOString() })
      .eq('id', userId);
  } catch {
    // Gracefully skip DB write if mood column hasn't been added yet
  }

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      `${senderName || 'Your partner'} updated status`,
      `Currently: ${mood}`,
      { type: 'mood' }
    ).catch(() => {});
  }
}

// ─── PARTNER STATUS POSTS ─────────────────────────────────────────────────────
export async function apiGetPartnerStatus(partnerId: string) {
  const { data, error } = await supabase
    .from('status_posts')
    .select('*')
    .eq('user_id', partnerId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) return [];
  return data || [];
}

export async function apiPublishStatus(
  userId: string,
  text: string,
  imageUrl?: string | null,
  partnerId?: string,
  senderName?: string
) {
  const { data, error } = await supabase
    .from('status_posts')
    .insert([
      {
        user_id: userId,
        text,
        image_url: imageUrl,
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      'New moment',
      `${senderName || 'Your partner'} shared a moment.`,
      { type: 'status' }
    ).catch(() => {});
  }

  return data;
}

// ─── MISS YOU PINGS ───────────────────────────────────────────────────────────
export async function apiSendPing(
  userId: string,
  partnerId: string,
  senderName?: string
) {
  const { data, error } = await supabase.from('pings').insert([
    {
      sender_id: userId,
      receiver_id: partnerId,
    },
  ]);

  if (error) throw new Error(error.message);

  sendNotificationToPartner(
    partnerId,
    'Heartbeat',
    `${senderName || 'Your partner'} sent you a pulse.`,
    { type: 'ping' }
  ).catch(() => {});

  return data;
}

export async function apiGetPings(userId: string) {
  const { data, error } = await supabase
    .from('pings')
    .select('*')
    .eq('receiver_id', userId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) return [];
  return data || [];
}

// ─── DAILY QUESTION & ANSWERS (E2EE) ──────────────────────────────────────────
export async function apiGetAnswers(
  dateKey: string,
  userId: string,
  partnerId?: string,
  partnerPublicKey?: string | null
) {
  let query = supabase.from('answers').select('*').eq('date_key', dateKey);
  if (partnerId) {
    query = query.or(`user_id.eq.${userId},user_id.eq.${partnerId}`);
  } else {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  const sharedSecret =
    partnerId && data.some((a: any) => isEncryptedPayload(a.answer_text))
      ? await getCoupleSharedSecret(userId, partnerPublicKey, partnerId)
      : null;

  return data.map((row: any) => ({
    ...row,
    answer_text: decryptE2E(row.answer_text, sharedSecret),
  }));
}

export async function apiSubmitAnswer(
  userId: string,
  partnerId: string | undefined,
  answerText: string,
  dateKey: string,
  questionId?: number,
  partnerPublicKey?: string | null
) {
  const sharedSecret = partnerId
    ? await getCoupleSharedSecret(userId, partnerPublicKey, partnerId)
    : null;
  const storedText = sharedSecret
    ? encryptE2E(answerText, sharedSecret)
    : answerText;

  const { data, error } = await supabase
    .from('answers')
    .insert([
      {
        user_id: userId,
        partner_id: partnerId || null,
        answer_text: storedText,
        date_key: dateKey,
        question_id: questionId || 1,
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      "Today's prompt",
      'Your partner answered today’s prompt. Reply to reveal.',
      { type: 'daily_question' }
    ).catch(() => {});
  }

  return data ? { ...data, answer_text: answerText } : data;
}

// ─── LOVE JAR / LETTERS (E2EE) ────────────────────────────────────────────────
export async function apiGetLoveJarNotes(
  userId: string,
  partnerPublicKey?: string | null
) {
  const { data, error } = await supabase
    .from('love_jar')
    .select('*')
    .eq('receiver_id', userId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const needsDecrypt = data.some((n: any) => isEncryptedPayload(n.content));
  if (!needsDecrypt) return data;

  const secretBySender = new Map<string, Uint8Array | null>();
  const results = [];

  for (const row of data) {
    if (!isEncryptedPayload(row.content)) {
      results.push(row);
      continue;
    }
    const senderKey = row.sender_id || 'unknown';
    if (!secretBySender.has(senderKey)) {
      const secret = await getCoupleSharedSecret(
        userId,
        partnerPublicKey,
        row.sender_id
      );
      secretBySender.set(senderKey, secret);
    }
    const sharedSecret = secretBySender.get(senderKey) || null;
    results.push({
      ...row,
      content: decryptE2E(row.content, sharedSecret),
    });
  }

  return results;
}

export async function apiSendLoveJarNote(
  senderId: string,
  receiverId: string,
  content: string,
  category?: string,
  isSealed?: boolean,
  partnerPublicKey?: string | null,
  unlockAt?: string | null
) {
  const sharedSecret = await getCoupleSharedSecret(
    senderId,
    partnerPublicKey,
    receiverId
  );
  const storedContent = sharedSecret
    ? encryptE2E(content, sharedSecret)
    : content;

  const payload: Record<string, any> = {
    sender_id: senderId,
    receiver_id: receiverId,
    content: storedContent,
  };
  if (category) payload.category = category;
  if (typeof isSealed === 'boolean') payload.is_sealed = isSealed;
  if (unlockAt) payload.unlock_at = unlockAt;

  let res = await supabase
    .from('love_jar')
    .insert([payload])
    .select()
    .single();

  if (res.error && unlockAt) {
    const retryPayload = { ...payload };
    delete retryPayload.unlock_at;
    res = await supabase
      .from('love_jar')
      .insert([retryPayload])
      .select()
      .single();
  }

  if (res.error && (category || typeof isSealed === 'boolean')) {
    res = await supabase
      .from('love_jar')
      .insert([{ sender_id: senderId, receiver_id: receiverId, content: storedContent }])
      .select()
      .single();
  }

  if (res.error) throw new Error(formatSupabaseError(res.error));

  if (receiverId) {
    sendNotificationToPartner(
      receiverId,
      isSealed ? 'Sealed letter' : 'New letter',
      isSealed
        ? `Received a sealed "${category || 'Anytime'}" letter.`
        : 'Received a new note in Letters.',
      { type: 'love_jar' }
    ).catch(() => {});
  }

  return res.data;
}

export async function apiTogglePinLoveJarNote(
  noteId: string,
  isPinned: boolean
) {
  try {
    const { data, error } = await supabase
      .from('love_jar')
      .update({ is_pinned: isPinned })
      .eq('id', noteId)
      .select()
      .single();
    if (error) return { id: noteId, is_pinned: isPinned };
    return data;
  } catch {
    return { id: noteId, is_pinned: isPinned };
  }
}

export async function apiOpenLoveJarNote(noteId: string) {
  const { data, error } = await supabase
    .from('love_jar')
    .update({ opened_at: new Date().toISOString() })
    .eq('id', noteId)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function apiDeleteLoveJarNote(noteId: string) {
  const { error } = await supabase.from('love_jar').delete().eq('id', noteId);
  if (error) throw new Error(formatSupabaseError(error));
}

// ─── CHAT MESSAGES (E2EE) ─────────────────────────────────────────────────────
export async function apiGetMessages(
  userId: string,
  partnerId: string,
  partnerPublicKey?: string | null
) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .or(
      `and(sender_id.eq.${userId},receiver_id.eq.${partnerId}),and(sender_id.eq.${partnerId},receiver_id.eq.${userId})`
    )
    .order('created_at', { ascending: true })
    .limit(100);

  if (error || !data) return [];

  const sharedSecret = data.some((m: any) => isEncryptedPayload(m.text))
    ? await getCoupleSharedSecret(userId, partnerPublicKey, partnerId)
    : null;

  return data.map((msg: any) => ({
    ...msg,
    text: msg.text ? decryptE2E(msg.text, sharedSecret) : msg.text,
  }));
}

export async function apiSendMessage(params: {
  senderId: string;
  receiverId: string;
  text?: string;
  audioUrl?: string;
  audioDuration?: number;
  imageUrl?: string;
  senderName?: string;
  partnerPublicKey?: string | null;
}) {
  let payloadText: string | null = params.text || null;
  let usedE2EE = false;

  if (params.text) {
    const sharedSecret = await getCoupleSharedSecret(
      params.senderId,
      params.partnerPublicKey,
      params.receiverId
    );
    if (sharedSecret) {
      payloadText = encryptE2E(params.text, sharedSecret);
      usedE2EE = true;
    }
  }

  const { data, error } = await supabase
    .from('messages')
    .insert([
      {
        sender_id: params.senderId,
        receiver_id: params.receiverId,
        text: payloadText,
        audio_url: params.audioUrl || null,
        audio_duration: params.audioDuration || 0,
        image_url: params.imageUrl || null,
        reactions: [],
        is_read: false,
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Zero-leak notification preview when end-to-end encrypted
  let preview = 'New message';
  if (usedE2EE) preview = 'New encrypted message';
  else if (params.text) preview = params.text;
  else if (params.imageUrl) preview = 'Sent a photo';
  else if (params.audioUrl) preview = 'Sent a voice note';

  sendNotificationToPartner(
    params.receiverId,
    params.senderName || 'New message',
    preview,
    { type: 'message' }
  ).catch(() => {});

  return data;
}

export async function apiUpdateMessageReaction(
  messageId: string,
  reactions: any[]
) {
  const { data, error } = await supabase
    .from('messages')
    .update({ reactions })
    .eq('id', messageId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

// ─── FILE UPLOADS TO SUPABASE STORAGE ─────────────────────────────────────────
export async function apiUploadFile(
  bucket: 'avatars' | 'photos' | 'audio',
  fileUri: string,
  mimeType: string
): Promise<string> {
  const ext =
    mimeType.includes('audio') || fileUri.endsWith('.m4a') ? 'm4a' : 'jpg';
  const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
  const contentType =
    mimeType || (ext === 'm4a' ? 'audio/m4a' : 'image/jpeg');

  try {
    const base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: 'base64',
    });
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

    const { error } = await supabase.storage
      .from(bucket)
      .upload(fileName, bytes, {
        contentType,
        upsert: true,
      });

    if (error) throw error;
  } catch {
    const response = await fetch(fileUri);
    const blob = await response.blob();

    const { error } = await supabase.storage
      .from(bucket)
      .upload(fileName, blob, {
        contentType,
        upsert: true,
      });

    if (error) {
      throw new Error(formatSupabaseError(error));
    }
  }

  const { data: publicData } = supabase.storage
    .from(bucket)
    .getPublicUrl(fileName);
  return publicData.publicUrl;
}

export async function apiMarkMessagesRead(userId: string, partnerId: string) {
  if (!userId || !partnerId) return;
  try {
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('sender_id', partnerId)
      .eq('receiver_id', userId)
      .eq('is_read', false);
  } catch {
    // non-fatal
  }
}

// ─── SHARED BUCKET LIST ───────────────────────────────────────────────────────
export async function apiGetBucketList(
  userId: string,
  partnerId?: string | null
) {
  let query = supabase
    .from('bucket_list')
    .select('*')
    .order('created_at', { ascending: false });

  if (partnerId) {
    query = query.or(
      `user_id.eq.${userId},user_id.eq.${partnerId},partner_id.eq.${userId}`
    );
  } else {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return data;
}

export async function apiAddBucketItem(
  userId: string,
  partnerId: string | null | undefined,
  title: string,
  category: string
) {
  const { data, error } = await supabase
    .from('bucket_list')
    .insert([
      {
        user_id: userId,
        partner_id: partnerId || null,
        title: title.trim(),
        category,
        completed: false,
      },
    ])
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function apiToggleBucketItem(id: string, completed: boolean) {
  const { data, error } = await supabase
    .from('bucket_list')
    .update({
      completed,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function apiDeleteBucketItem(id: string) {
  const { error } = await supabase.from('bucket_list').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error));
}

// ─── SHARED ALBUM ─────────────────────────────────────────────────────────────
export async function apiGetSharedAlbum(
  userId: string,
  partnerId?: string | null
) {
  let query = supabase
    .from('shared_album')
    .select('*')
    .order('taken_at', { ascending: false });

  if (partnerId) {
    query = query.or(
      `user_id.eq.${userId},user_id.eq.${partnerId},partner_id.eq.${userId}`
    );
  } else {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error || !data) return [];
  return data;
}

export async function apiAddAlbumPhoto(params: {
  userId: string;
  partnerId?: string | null;
  imageUrl: string;
  caption?: string | null;
  location?: string | null;
  collection?: string;
  takenAt?: string;
  inYearbook?: boolean;
}) {
  const { data, error } = await supabase
    .from('shared_album')
    .insert([
      {
        user_id: params.userId,
        partner_id: params.partnerId || null,
        image_url: params.imageUrl,
        caption: params.caption || null,
        location: params.location || null,
        collection: params.collection || 'Together',
        taken_at: params.takenAt || new Date().toISOString(),
        is_favorite: false,
        in_yearbook: Boolean(params.inYearbook),
      },
    ])
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function apiUpdateAlbumPhoto(
  id: string,
  updates: { is_favorite?: boolean; in_yearbook?: boolean; caption?: string }
) {
  const { data, error } = await supabase
    .from('shared_album')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function apiDeleteAlbumPhoto(id: string) {
  const { error } = await supabase.from('shared_album').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error));
}
