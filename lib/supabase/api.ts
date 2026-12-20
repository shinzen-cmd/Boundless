import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './client';
import { sendNotificationToPartner } from '../notifications';
import {
  classifyAppError,
  formatAppError,
  formatSupabaseError,
  isMissingSchemaError,
} from '../errors';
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
import {
  CoupleCountdownRecord,
  CoupleStreakRecord,
  DailyCheckinRecord,
  RitualType,
  computeStreakUpdate,
  getCoupleKey,
  getLocalDateKey,
} from '../engagement/streaks';
import {
  GameSessionRecord,
  HeartsGridState,
  InteractiveGameType,
  KnowMeQuizState,
  ThisOrThatState,
  TruthDareState,
  applyHeartsGridMove,
  applyTruthDareTurn,
  createInitialGameSession,
  mergeConcurrentGameState,
  resetHeartsGridRound,
  submitKnowMeQuizAnswers,
  submitThisOrThatAnswers,
} from '../games/engine';

export {
  classifyAppError,
  formatAppError,
  formatSupabaseError,
  isMissingSchemaError,
};

const PAIRING_CODE_TTL_MS = 24 * 60 * 60 * 1000;
const FALLBACK_MEMORY = new Map<string, string>();
const STREAK_MILESTONES = new Set([3, 7, 14, 21, 30, 50, 100, 180, 365]);
let lastBucketFallbackKey: string | null = null;
let lastAlbumFallbackKey: string | null = null;
let lastLoveJarUserId: string | null = null;

function getNextCodeExpiry(): string {
  return new Date(Date.now() + PAIRING_CODE_TTL_MS).toISOString();
}

async function readLocalFallback<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // fallback to memory map below
  }
  const mem = FALLBACK_MEMORY.get(key);
  if (mem) {
    try {
      return JSON.parse(mem) as T;
    } catch {
      // ignore
    }
  }
  return fallback;
}

async function writeLocalFallback<T>(key: string, value: T): Promise<void> {
  const serialized = JSON.stringify(value);
  FALLBACK_MEMORY.set(key, serialized);
  try {
    await AsyncStorage.setItem(key, serialized);
  } catch {
    // non-fatal
  }
}

async function getFallbackKeysByPrefix(
  prefix: string,
  preferredKey?: string | null
): Promise<string[]> {
  const keys = new Set<string>();
  if (preferredKey) keys.add(preferredKey);
  for (const k of FALLBACK_MEMORY.keys()) {
    if (k.startsWith(prefix)) keys.add(k);
  }
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    for (const k of allKeys) {
      if (k.startsWith(prefix)) keys.add(k);
    }
  } catch {
    // non-fatal
  }
  return Array.from(keys);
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
  partner_need_today?: string | null;
  partner_love_language?: string | null;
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
  need_today?: string | null;
  love_language?: string | null;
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
    throw new Error(formatAppError(error, 'auth'));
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
      formatAppError(
        authError || new Error('Invalid or expired 6-digit verification code'),
        'auth'
      )
    );
  }

  const { data: existingUser } = await supabase
    .from('users')
    .select('*')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existingUser) {
    if (
      name &&
      name.trim() &&
      (!existingUser.name || existingUser.name === 'User')
    ) {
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
  const tz =
    timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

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

  if (insertRes.error && isMissingSchemaError(insertRes.error)) {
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
    throw new Error(
      formatAppError(
        insertRes.error || new Error('Failed to register account'),
        'auth'
      )
    );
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
      throw new Error(formatAppError(fallback.error));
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

  let shouldFallbackToDirectLookup = false;
  try {
    const rpcRes = await supabase.rpc('pair_with_code', {
      target_code: rawCode.trim().toUpperCase(),
    });
    if (!rpcRes.error && rpcRes.data) {
      if (
        typeof rpcRes.data === 'object' &&
        'ok' in (rpcRes.data as Record<string, unknown>)
      ) {
        const structured = rpcRes.data as { ok?: boolean; error?: string };
        if (structured.ok === false) {
          throw new Error(
            structured.error || 'Could not pair with this code.'
          );
        }
      }
      await ensureUserIdentityKey(userId);
      return await apiGetMe(userId);
    }
    if (rpcRes.error) {
      if (isMissingSchemaError(rpcRes.error)) {
        shouldFallbackToDirectLookup = true;
      } else {
        throw new Error(formatAppError(rpcRes.error));
      }
    }
  } catch (rpcErr: any) {
    if (!shouldFallbackToDirectLookup) {
      if (isMissingSchemaError(rpcErr)) {
        shouldFallbackToDirectLookup = true;
      } else {
        throw rpcErr;
      }
    }
  }

  if (!shouldFallbackToDirectLookup) {
    throw new Error('Could not complete pairing right now. Please try again.');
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

  const { data: partners, error: partnerErr } = await supabase
    .from('users')
    .select('*')
    .in('pairing_code', Array.from(candidateCodes))
    .limit(2);

  const partner = partners?.[0];
  if (partnerErr || !partner) {
    throw new Error(
      partnerErr && !isMissingSchemaError(partnerErr)
        ? formatAppError(partnerErr)
        : 'Invalid pairing code. Double-check with your partner.'
    );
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

  const { data: me, error: meErr } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (meErr || !me) {
    throw new Error(formatAppError(meErr || new Error('User profile not found.')));
  }

  if (me.partner_id) {
    throw new Error(
      'You are already linked with a partner. Unlink in Settings first.'
    );
  }

  if (partner.partner_id) {
    throw new Error('This account is already linked with another partner.');
  }

  const myKeyPair = await ensureUserIdentityKey(userId);
  const partnerPubKey = partner.public_key || null;
  const safetyFingerprint = partnerPubKey
    ? computeSafetyNumber(myKeyPair.publicKey, partnerPubKey)
    : null;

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

  if (claimRes.error && isMissingSchemaError(claimRes.error)) {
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
    throw new Error(
      claimRes.error
        ? formatAppError(claimRes.error)
        : 'This pairing code was just claimed or is no longer available.'
    );
  }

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

  if (selfUpdate.error && isMissingSchemaError(selfUpdate.error)) {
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
    throw new Error(formatAppError(selfUpdate.error));
  }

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

export const apiPairWithCode = apiPair;

export async function apiUnpair(userId: string): Promise<AppUser> {
  let shouldFallbackToDirectUpdate = false;
  try {
    const rpcRes = await supabase.rpc('unpair_couple');
    if (!rpcRes.error && rpcRes.data) {
      if (
        typeof rpcRes.data === 'object' &&
        'ok' in (rpcRes.data as Record<string, unknown>)
      ) {
        const structured = rpcRes.data as { ok?: boolean; error?: string };
        if (structured.ok === false) {
          throw new Error(
            structured.error || 'Could not unlink partner right now.'
          );
        }
      }
      return await apiGetMe(userId);
    }
    if (rpcRes.error) {
      if (isMissingSchemaError(rpcRes.error)) {
        shouldFallbackToDirectUpdate = true;
      } else {
        throw new Error(formatAppError(rpcRes.error));
      }
    }
  } catch (rpcErr: any) {
    if (!shouldFallbackToDirectUpdate) {
      if (isMissingSchemaError(rpcErr)) {
        shouldFallbackToDirectUpdate = true;
      } else {
        throw rpcErr;
      }
    }
  }

  if (!shouldFallbackToDirectUpdate) {
    return await apiGetMe(userId);
  }

  const { data: me, error: meErr } = await supabase
    .from('users')
    .select('id, partner_id')
    .eq('id', userId)
    .single();

  if (meErr) {
    throw new Error(formatAppError(meErr));
  }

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
  const { error: updateErr } = await supabase
    .from('users')
    .update({
      partner_id: null,
      partner_name: null,
      pairing_code: newMyCode,
    })
    .eq('id', userId);

  if (updateErr) {
    throw new Error(formatAppError(updateErr));
  }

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
    throw new Error(formatAppError(error || new Error('User not found')));
  }

  const localPrefs = await readLocalFallback<{
    need_today?: string | null;
    love_language?: string | null;
    mood?: string | null;
  }>(`boundless_fallback:user_prefs:${userId}`, {});

  if (!data.need_today && localPrefs.need_today) {
    data.need_today = localPrefs.need_today;
  }
  if (!data.love_language && localPrefs.love_language) {
    data.love_language = localPrefs.love_language;
  }
  if (!data.mood && localPrefs.mood) {
    data.mood = localPrefs.mood;
  }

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
        'name, avatar_url, timezone, home_city, last_seen, mood, need_today, love_language, public_key, partner_id'
      )
      .eq('id', data.partner_id)
      .single();

    if (!partnerErr && fullPartner) {
      partner = fullPartner;
    } else {
      const { data: midPartner, error: midErr } = await supabase
        .from('users')
        .select(
          'name, avatar_url, timezone, home_city, last_seen, mood, public_key, partner_id'
        )
        .eq('id', data.partner_id)
        .single();
      if (!midErr && midPartner) {
        partner = midPartner;
      } else {
        const { data: basePartner } = await supabase
          .from('users')
          .select('name, avatar_url, timezone, home_city, last_seen, partner_id')
          .eq('id', data.partner_id)
          .single();
        partner = basePartner;
      }
    }

    if (partner) {
      data.partner_name = partner.name;
      data.partner_avatar = partner.avatar_url;
      data.partner_timezone = partner.timezone;
      data.partner_home_city = partner.home_city;
      data.partner_last_seen = partner.last_seen;
      data.partner_mood = partner.mood || null;
      data.partner_need_today = partner.need_today || null;
      data.partner_love_language = partner.love_language || null;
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
    (isMissingSchemaError(res.error) ||
      'anniversary_date' in updates ||
      'last_seen_together_at' in updates ||
      'need_today' in updates ||
      'love_language' in updates)
  ) {
    const safeUpdates: Record<string, any> = { ...updates };
    delete safeUpdates.anniversary_date;
    delete safeUpdates.last_seen_together_at;
    delete safeUpdates.need_today;
    delete safeUpdates.love_language;
    if (Object.keys(safeUpdates).length > 0) {
      res = await supabase
        .from('users')
        .update(safeUpdates)
        .eq('id', userId)
        .select()
        .single();
    } else {
      res = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();
    }
  }

  if (res.error || !res.data) throw new Error(formatAppError(res.error));
  const data = res.data;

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
    ...('need_today' in updates
      ? { need_today: updates.need_today ?? null }
      : {}),
    ...('love_language' in updates
      ? { love_language: updates.love_language ?? null }
      : {}),
  } as AppUser;
}

export async function apiUpdateMood(
  userId: string,
  mood: string,
  partnerId?: string,
  senderName?: string
): Promise<void> {
  const localPrefs = await readLocalFallback<Record<string, any>>(
    `boundless_fallback:user_prefs:${userId}`,
    {}
  );
  await writeLocalFallback(`boundless_fallback:user_prefs:${userId}`, {
    ...localPrefs,
    mood,
  });

  try {
    const { error } = await supabase
      .from('users')
      .update({ mood, mood_updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error && !isMissingSchemaError(error)) {
      console.warn('Mood sync warning:', formatAppError(error));
    }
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

export async function apiUpdateNeedToday(
  userId: string,
  needToday: string,
  partnerId?: string,
  senderName?: string
): Promise<string> {
  const localPrefs = await readLocalFallback<Record<string, any>>(
    `boundless_fallback:user_prefs:${userId}`,
    {}
  );
  await writeLocalFallback(`boundless_fallback:user_prefs:${userId}`, {
    ...localPrefs,
    need_today: needToday,
  });

  try {
    const { error } = await supabase
      .from('users')
      .update({ need_today: needToday })
      .eq('id', userId);
    if (error && !isMissingSchemaError(error)) {
      throw new Error(formatAppError(error));
    }
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      throw new Error(formatAppError(err));
    }
  }

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      `${senderName || 'Your partner'} shared what helps today`,
      `Needs today: ${needToday}`,
      { type: 'mood' }
    ).catch(() => {});
  }

  return needToday;
}

export async function apiUpdateLoveLanguage(
  userId: string,
  loveLanguage: string
): Promise<string> {
  const localPrefs = await readLocalFallback<Record<string, any>>(
    `boundless_fallback:user_prefs:${userId}`,
    {}
  );
  await writeLocalFallback(`boundless_fallback:user_prefs:${userId}`, {
    ...localPrefs,
    love_language: loveLanguage,
  });

  try {
    const { error } = await supabase
      .from('users')
      .update({ love_language: loveLanguage })
      .eq('id', userId);
    if (error && !isMissingSchemaError(error)) {
      throw new Error(formatAppError(error));
    }
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      throw new Error(formatAppError(err));
    }
  }

  return loveLanguage;
}

// ─── PARTNER STATUS POSTS & LIKES ────────────────────────────────────────────
export async function apiGetPartnerStatus(partnerId: string) {
  const { data, error } = await supabase
    .from('status_posts')
    .select('*')
    .eq('user_id', partnerId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) return [];

  const localLikes = await readLocalFallback<Record<string, string[]>>(
    `boundless_fallback:post_likes:${partnerId}`,
    {}
  );

  return data.map((row: any) => ({
    ...row,
    liked_by: Array.isArray(row.liked_by)
      ? row.liked_by
      : localLikes[row.id] || [],
  }));
}

export async function apiPublishStatus(
  userId: string,
  text: string,
  imageUrl?: string | null,
  partnerId?: string,
  senderName?: string
) {
  let res = await supabase
    .from('status_posts')
    .insert([
      {
        user_id: userId,
        text,
        image_url: imageUrl,
        liked_by: [],
      },
    ])
    .select()
    .single();

  if (res.error && isMissingSchemaError(res.error)) {
    res = await supabase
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
  }

  if (res.error) throw new Error(formatAppError(res.error));

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      'New moment',
      `${senderName || 'Your partner'} shared a moment.`,
      { type: 'status', postId: res.data?.id }
    ).catch(() => {});
  }

  return res.data;
}

export async function apiTogglePostLike(
  postId: string,
  userId: string,
  partnerId?: string | null,
  senderName?: string
): Promise<{ id: string; liked_by: string[]; liked: boolean }> {
  const ownerKey = partnerId || userId;
  const fallbackKey = `boundless_fallback:post_likes:${ownerKey}`;
  const localLikesMap = await readLocalFallback<Record<string, string[]>>(
    fallbackKey,
    {}
  );

  try {
    const { data: row, error: fetchErr } = await supabase
      .from('status_posts')
      .select('id, user_id, liked_by')
      .eq('id', postId)
      .maybeSingle();

    if (fetchErr && isMissingSchemaError(fetchErr)) {
      const current = localLikesMap[postId] || [];
      const already = current.includes(userId);
      const next = already
        ? current.filter((id) => id !== userId)
        : [...current, userId];
      localLikesMap[postId] = next;
      await writeLocalFallback(fallbackKey, localLikesMap);
      if (!already && partnerId) {
        sendNotificationToPartner(
          partnerId,
          'Moment appreciated',
          `${senderName || 'Your partner'} loved your moment.`,
          { type: 'like', postId }
        ).catch(() => {});
      }
      return { id: postId, liked_by: next, liked: !already };
    }

    if (fetchErr) throw new Error(formatAppError(fetchErr));

    const current = Array.isArray(row?.liked_by)
      ? (row.liked_by as string[])
      : localLikesMap[postId] || [];
    const already = current.includes(userId);
    const next = already
      ? current.filter((id) => id !== userId)
      : [...current, userId];

    localLikesMap[postId] = next;
    await writeLocalFallback(fallbackKey, localLikesMap);

    const { error: updateErr } = await supabase
      .from('status_posts')
      .update({ liked_by: next })
      .eq('id', postId);

    if (updateErr && !isMissingSchemaError(updateErr)) {
      throw new Error(formatAppError(updateErr));
    }

    const notifyTarget = partnerId || row?.user_id;
    if (!already && notifyTarget && notifyTarget !== userId) {
      sendNotificationToPartner(
        notifyTarget,
        'Moment appreciated',
        `${senderName || 'Your partner'} loved your moment.`,
        { type: 'like', postId }
      ).catch(() => {});
    }

    return { id: postId, liked_by: next, liked: !already };
  } catch (err) {
    if (isMissingSchemaError(err)) {
      const current = localLikesMap[postId] || [];
      const already = current.includes(userId);
      const next = already
        ? current.filter((id) => id !== userId)
        : [...current, userId];
      localLikesMap[postId] = next;
      await writeLocalFallback(fallbackKey, localLikesMap);
      return { id: postId, liked_by: next, liked: !already };
    }
    throw new Error(formatAppError(err));
  }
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

  if (error) throw new Error(formatAppError(error));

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

  if (error) throw new Error(formatAppError(error));

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      "Today's prompt",
      'Your partner answered today’s prompt. Reply to reveal.',
      { type: 'daily_question', dateKey }
    ).catch(() => {});
  }

  return data ? { ...data, answer_text: answerText } : data;
}

// ─── LOVE JAR / LETTERS (E2EE) ────────────────────────────────────────────────
export async function apiGetLoveJarNotes(
  userId: string,
  partnerPublicKey?: string | null
) {
  lastLoveJarUserId = userId;
  const { data, error } = await supabase
    .from('love_jar')
    .select('*')
    .eq('receiver_id', userId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const localUnlockMap = await readLocalFallback<Record<string, string>>(
    `boundless_fallback:love_jar_unlocks:${userId}`,
    {}
  );
  const localPinMap = await readLocalFallback<Record<string, boolean>>(
    `boundless_fallback:love_jar_pins:${userId}`,
    {}
  );

  const enriched = data.map((row: any) => ({
    ...row,
    unlock_at: row.unlock_at ?? localUnlockMap[row.id] ?? null,
    is_pinned:
      typeof row.is_pinned === 'boolean'
        ? row.is_pinned
        : Boolean(localPinMap[row.id]),
  }));

  const needsDecrypt = enriched.some((n: any) => isEncryptedPayload(n.content));
  if (!needsDecrypt) return enriched;

  const secretBySender = new Map<string, Uint8Array | null>();
  const results = [];

  for (const row of enriched) {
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

  let usedUnlockFallback = false;
  if (res.error && unlockAt && isMissingSchemaError(res.error)) {
    usedUnlockFallback = true;
    const retryPayload = { ...payload };
    delete retryPayload.unlock_at;
    res = await supabase
      .from('love_jar')
      .insert([retryPayload])
      .select()
      .single();
  }

  if (
    res.error &&
    (category || typeof isSealed === 'boolean') &&
    isMissingSchemaError(res.error)
  ) {
    res = await supabase
      .from('love_jar')
      .insert([
        { sender_id: senderId, receiver_id: receiverId, content: storedContent },
      ])
      .select()
      .single();
  }

  if (res.error) throw new Error(formatAppError(res.error));

  if (usedUnlockFallback && unlockAt && res.data?.id && receiverId) {
    const existing = await readLocalFallback<Record<string, string>>(
      `boundless_fallback:love_jar_unlocks:${receiverId}`,
      {}
    );
    existing[res.data.id] = unlockAt;
    await writeLocalFallback(
      `boundless_fallback:love_jar_unlocks:${receiverId}`,
      existing
    );
  }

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

  return {
    ...res.data,
    unlock_at: res.data?.unlock_at ?? unlockAt ?? null,
    content,
  };
}

export async function apiTogglePinLoveJarNote(
  noteId: string,
  isPinned: boolean,
  userId?: string
) {
  const persistLocalPin = async () => {
    const preferredKey =
      userId || lastLoveJarUserId
        ? `boundless_fallback:love_jar_pins:${userId || lastLoveJarUserId}`
        : null;
    const keys = await getFallbackKeysByPrefix(
      'boundless_fallback:love_jar_pins:',
      preferredKey
    );
    const targets =
      keys.length > 0
        ? keys
        : preferredKey
          ? [preferredKey]
          : ['boundless_fallback:love_jar_pins:default'];
    for (const k of targets) {
      const pins = await readLocalFallback<Record<string, boolean>>(k, {});
      pins[noteId] = isPinned;
      await writeLocalFallback(k, pins);
    }
  };

  try {
    const { data, error } = await supabase
      .from('love_jar')
      .update({ is_pinned: isPinned })
      .eq('id', noteId)
      .select()
      .single();
    if (error) {
      if (isMissingSchemaError(error)) {
        await persistLocalPin();
        return { id: noteId, is_pinned: isPinned };
      }
      throw new Error(formatAppError(error));
    }
    return data;
  } catch (err) {
    if (isMissingSchemaError(err)) {
      await persistLocalPin();
      return { id: noteId, is_pinned: isPinned };
    }
    throw new Error(formatAppError(err));
  }
}

export async function apiOpenLoveJarNote(noteId: string) {
  const { data, error } = await supabase
    .from('love_jar')
    .update({ opened_at: new Date().toISOString() })
    .eq('id', noteId)
    .select()
    .single();

  if (error) throw new Error(formatAppError(error));
  return data;
}

export async function apiDeleteLoveJarNote(noteId: string) {
  const { error } = await supabase.from('love_jar').delete().eq('id', noteId);
  if (error) throw new Error(formatAppError(error));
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

  if (error) throw new Error(formatAppError(error));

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

  if (error) throw new Error(formatAppError(error));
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
  } catch (primaryErr) {
    try {
      const response = await fetch(fileUri);
      const blob = await response.blob();

      const { error } = await supabase.storage
        .from(bucket)
        .upload(fileName, blob, {
          contentType,
          upsert: true,
        });

      if (error) {
        throw new Error(formatAppError(error, 'storage'));
      }
    } catch (fallbackErr) {
      throw new Error(formatAppError(fallbackErr || primaryErr, 'storage'));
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
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:bucket_list:${coupleKey}`;
  lastBucketFallbackKey = fallbackKey;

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
  if (error) {
    if (isMissingSchemaError(error)) {
      return await readLocalFallback<any[]>(fallbackKey, []);
    }
    return [];
  }
  return data || [];
}

export async function apiAddBucketItem(
  userId: string,
  partnerId: string | null | undefined,
  title: string,
  category: string
) {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:bucket_list:${coupleKey}`;
  lastBucketFallbackKey = fallbackKey;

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

  if (error) {
    if (isMissingSchemaError(error)) {
      const item = {
        id: `local-bucket-${Date.now()}`,
        user_id: userId,
        partner_id: partnerId || null,
        title: title.trim(),
        category,
        completed: false,
        completed_at: null,
        created_at: new Date().toISOString(),
      };
      const prev = await readLocalFallback<any[]>(fallbackKey, []);
      await writeLocalFallback(fallbackKey, [item, ...prev]);
      return item;
    }
    throw new Error(formatAppError(error));
  }

  if (partnerId) {
    sendNotificationToPartner(
      partnerId,
      'New dream added',
      `Added "${title.trim()}" to your shared Bucket List.`,
      { type: 'bucket_list' }
    ).catch(() => {});
  }

  return data;
}

export async function apiToggleBucketItem(
  id: string,
  completed: boolean,
  userId?: string,
  partnerId?: string | null
) {
  const completedAt = completed ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from('bucket_list')
    .update({
      completed,
      completed_at: completedAt,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      const preferredKey = userId
        ? `boundless_fallback:bucket_list:${getCoupleKey(userId, partnerId)}`
        : lastBucketFallbackKey;
      const keys = await getFallbackKeysByPrefix(
        'boundless_fallback:bucket_list:',
        preferredKey
      );
      let updatedItem: any = { id, completed, completed_at: completedAt };
      for (const k of keys) {
        const list = await readLocalFallback<any[]>(k, []);
        let touched = false;
        const nextList = list.map((item) => {
          if (item.id === id) {
            touched = true;
            updatedItem = { ...item, completed, completed_at: completedAt };
            return updatedItem;
          }
          return item;
        });
        if (touched) {
          await writeLocalFallback(k, nextList);
        }
      }
      return updatedItem;
    }
    throw new Error(formatAppError(error));
  }
  return data;
}

export async function apiDeleteBucketItem(
  id: string,
  userId?: string,
  partnerId?: string | null
) {
  const { error } = await supabase.from('bucket_list').delete().eq('id', id);
  if (error) {
    if (isMissingSchemaError(error)) {
      const preferredKey = userId
        ? `boundless_fallback:bucket_list:${getCoupleKey(userId, partnerId)}`
        : lastBucketFallbackKey;
      const keys = await getFallbackKeysByPrefix(
        'boundless_fallback:bucket_list:',
        preferredKey
      );
      for (const k of keys) {
        const list = await readLocalFallback<any[]>(k, []);
        const nextList = list.filter((item) => item.id !== id);
        if (nextList.length !== list.length) {
          await writeLocalFallback(k, nextList);
        }
      }
      return;
    }
    throw new Error(formatAppError(error));
  }
}

// ─── SHARED ALBUM ─────────────────────────────────────────────────────────────
export async function apiGetSharedAlbum(
  userId: string,
  partnerId?: string | null
) {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:shared_album:${coupleKey}`;
  lastAlbumFallbackKey = fallbackKey;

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
  if (error) {
    if (isMissingSchemaError(error)) {
      return await readLocalFallback<any[]>(fallbackKey, []);
    }
    return [];
  }
  return data || [];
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
  const coupleKey = getCoupleKey(params.userId, params.partnerId);
  const fallbackKey = `boundless_fallback:shared_album:${coupleKey}`;
  lastAlbumFallbackKey = fallbackKey;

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

  if (error) {
    if (isMissingSchemaError(error)) {
      const photo = {
        id: `local-album-${Date.now()}`,
        user_id: params.userId,
        partner_id: params.partnerId || null,
        image_url: params.imageUrl,
        caption: params.caption || null,
        location: params.location || null,
        collection: params.collection || 'Together',
        taken_at: params.takenAt || new Date().toISOString(),
        is_favorite: false,
        in_yearbook: Boolean(params.inYearbook),
        created_at: new Date().toISOString(),
      };
      const prev = await readLocalFallback<any[]>(fallbackKey, []);
      await writeLocalFallback(fallbackKey, [photo, ...prev]);
      return photo;
    }
    throw new Error(formatAppError(error));
  }

  if (params.partnerId) {
    sendNotificationToPartner(
      params.partnerId,
      'Shared Album',
      'Added a new keepsake photo to your Shared Album.',
      { type: 'shared_album' }
    ).catch(() => {});
  }

  return data;
}

export async function apiUpdateAlbumPhoto(
  id: string,
  updates: { is_favorite?: boolean; in_yearbook?: boolean; caption?: string },
  userId?: string,
  partnerId?: string | null
) {
  const { data, error } = await supabase
    .from('shared_album')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      const preferredKey = userId
        ? `boundless_fallback:shared_album:${getCoupleKey(userId, partnerId)}`
        : lastAlbumFallbackKey;
      const keys = await getFallbackKeysByPrefix(
        'boundless_fallback:shared_album:',
        preferredKey
      );
      let updatedPhoto: any = { id, ...updates };
      for (const k of keys) {
        const list = await readLocalFallback<any[]>(k, []);
        let touched = false;
        const nextList = list.map((p) => {
          if (p.id === id) {
            touched = true;
            updatedPhoto = { ...p, ...updates };
            return updatedPhoto;
          }
          return p;
        });
        if (touched) {
          await writeLocalFallback(k, nextList);
        }
      }
      return updatedPhoto;
    }
    throw new Error(formatAppError(error));
  }
  return data;
}

export async function apiDeleteAlbumPhoto(
  id: string,
  userId?: string,
  partnerId?: string | null
) {
  const { error } = await supabase.from('shared_album').delete().eq('id', id);
  if (error) {
    if (isMissingSchemaError(error)) {
      const preferredKey = userId
        ? `boundless_fallback:shared_album:${getCoupleKey(userId, partnerId)}`
        : lastAlbumFallbackKey;
      const keys = await getFallbackKeysByPrefix(
        'boundless_fallback:shared_album:',
        preferredKey
      );
      for (const k of keys) {
        const list = await readLocalFallback<any[]>(k, []);
        const nextList = list.filter((p) => p.id !== id);
        if (nextList.length !== list.length) {
          await writeLocalFallback(k, nextList);
        }
      }
      return;
    }
    throw new Error(formatAppError(error));
  }
}

// ─── DAILY CHECK-INS, STREAKS & COUNTDOWNS ───────────────────────────────────
export async function apiGetDailyCheckins(
  userId: string,
  partnerId?: string | null,
  dateKey: string = getLocalDateKey()
): Promise<DailyCheckinRecord[]> {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:daily_checkins:${coupleKey}`;

  let query = supabase
    .from('daily_checkins')
    .select('*')
    .eq('date_key', dateKey)
    .order('created_at', { ascending: false });

  if (partnerId) {
    query = query.or(`user_id.eq.${userId},user_id.eq.${partnerId}`);
  } else {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) {
      const local = await readLocalFallback<DailyCheckinRecord[]>(
        fallbackKey,
        []
      );
      return local.filter((c) => c.date_key === dateKey);
    }
    return [];
  }
  return (data || []) as DailyCheckinRecord[];
}

export async function apiGetCoupleStreak(
  userId: string,
  partnerId?: string | null
): Promise<CoupleStreakRecord | null> {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:couple_streaks:${coupleKey}`;

  const { data, error } = await supabase
    .from('couple_streaks')
    .select('*')
    .eq('couple_key', coupleKey)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return await readLocalFallback<CoupleStreakRecord | null>(
        fallbackKey,
        null
      );
    }
    return null;
  }
  return (data as CoupleStreakRecord) || null;
}

export async function apiRecordDailyCheckin(params: {
  userId: string;
  partnerId?: string | null;
  ritualType: RitualType;
  mood?: string | null;
  needToday?: string | null;
  note?: string | null;
  dateKey?: string;
  senderName?: string;
}): Promise<{
  checkin: DailyCheckinRecord;
  streak: CoupleStreakRecord;
}> {
  const dateKey = params.dateKey || getLocalDateKey();
  const coupleKey = getCoupleKey(params.userId, params.partnerId);
  const checkinsFallbackKey = `boundless_fallback:daily_checkins:${coupleKey}`;
  const streakFallbackKey = `boundless_fallback:couple_streaks:${coupleKey}`;

  const rowPayload = {
    user_id: params.userId,
    partner_id: params.partnerId || null,
    date_key: dateKey,
    ritual_type: params.ritualType,
    mood: params.mood ?? null,
    need_today: params.needToday ?? null,
    note: params.note ?? null,
  };

  let savedCheckin: DailyCheckinRecord | null = null;
  const { data: dbCheckin, error: checkinErr } = await supabase
    .from('daily_checkins')
    .upsert([rowPayload], { onConflict: 'user_id,date_key,ritual_type' })
    .select()
    .single();

  if (checkinErr) {
    if (!isMissingSchemaError(checkinErr)) {
      throw new Error(formatAppError(checkinErr));
    }
    savedCheckin = {
      id: `local-checkin-${dateKey}-${params.ritualType}`,
      ...rowPayload,
      created_at: new Date().toISOString(),
    };
    const existing = await readLocalFallback<DailyCheckinRecord[]>(
      checkinsFallbackKey,
      []
    );
    const filtered = existing.filter(
      (c) =>
        !(
          c.user_id === params.userId &&
          c.date_key === dateKey &&
          c.ritual_type === params.ritualType
        )
    );
    await writeLocalFallback(checkinsFallbackKey, [savedCheckin, ...filtered]);
  } else {
    savedCheckin = dbCheckin as DailyCheckinRecord;
  }

  // Update couple streak
  const existingStreak = await apiGetCoupleStreak(
    params.userId,
    params.partnerId
  );
  const ids = params.partnerId
    ? [params.userId, params.partnerId].sort()
    : [params.userId];
  const baseStreak: Partial<CoupleStreakRecord> = {
    ...(existingStreak || {}),
    couple_key: coupleKey,
    user_one_id: ids[0],
    user_two_id: ids[1] ?? null,
  };
  const nextStreak = computeStreakUpdate(baseStreak, dateKey);

  let savedStreak = nextStreak;
  const { data: dbStreak, error: streakErr } = await supabase
    .from('couple_streaks')
    .upsert([nextStreak], { onConflict: 'couple_key' })
    .select()
    .single();

  if (streakErr) {
    if (isMissingSchemaError(streakErr)) {
      await writeLocalFallback(streakFallbackKey, nextStreak);
    }
  } else if (dbStreak) {
    savedStreak = dbStreak as CoupleStreakRecord;
  }

  if (
    params.partnerId &&
    (params.ritualType === 'morning' ||
      params.ritualType === 'midday' ||
      params.ritualType === 'night')
  ) {
    sendNotificationToPartner(
      params.partnerId,
      'Daily check-in',
      `${params.senderName || 'Your partner'} shared a ${params.ritualType} check-in.`,
      { type: 'daily_checkin', dateKey }
    ).catch(() => {});

    if (
      existingStreak?.last_completed_date !== dateKey &&
      STREAK_MILESTONES.has(savedStreak.current_streak)
    ) {
      sendNotificationToPartner(
        params.partnerId,
        `${savedStreak.current_streak}-day streak`,
        `You and ${params.senderName || 'your partner'} reached a ${savedStreak.current_streak}-day connection streak.`,
        { type: 'streak_milestone', dateKey }
      ).catch(() => {});
    }
  }

  return {
    checkin: savedCheckin,
    streak: savedStreak,
  };
}

export async function apiGetCountdowns(
  userId: string,
  partnerId?: string | null
): Promise<CoupleCountdownRecord[]> {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:couple_countdowns:${coupleKey}`;

  let query = supabase
    .from('couple_countdowns')
    .select('*')
    .order('target_date', { ascending: true });

  if (partnerId) {
    query = query.or(
      `user_id.eq.${userId},user_id.eq.${partnerId},partner_id.eq.${userId}`
    );
  } else {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) {
      return await readLocalFallback<CoupleCountdownRecord[]>(fallbackKey, []);
    }
    return [];
  }
  return (data || []) as CoupleCountdownRecord[];
}

export async function apiAddCountdown(params: {
  userId: string;
  partnerId?: string | null;
  title: string;
  targetDate: string;
  category?: string;
}): Promise<CoupleCountdownRecord> {
  const coupleKey = getCoupleKey(params.userId, params.partnerId);
  const fallbackKey = `boundless_fallback:couple_countdowns:${coupleKey}`;

  const payload = {
    user_id: params.userId,
    partner_id: params.partnerId || null,
    title: params.title.trim(),
    target_date: params.targetDate,
    category: params.category || 'Reunion',
  };

  const { data, error } = await supabase
    .from('couple_countdowns')
    .insert([payload])
    .select()
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      const localItem: CoupleCountdownRecord = {
        id: `local-countdown-${Date.now()}`,
        ...payload,
        created_at: new Date().toISOString(),
      };
      const prev = await readLocalFallback<CoupleCountdownRecord[]>(
        fallbackKey,
        []
      );
      await writeLocalFallback(fallbackKey, [localItem, ...prev]);
      return localItem;
    }
    throw new Error(formatAppError(error));
  }

  return data as CoupleCountdownRecord;
}

export async function apiDeleteCountdown(
  id: string,
  userId?: string,
  partnerId?: string | null
): Promise<void> {
  const { error } = await supabase
    .from('couple_countdowns')
    .delete()
    .eq('id', id);

  if (error) {
    if (isMissingSchemaError(error) && userId) {
      const coupleKey = getCoupleKey(userId, partnerId);
      const fallbackKey = `boundless_fallback:couple_countdowns:${coupleKey}`;
      const prev = await readLocalFallback<CoupleCountdownRecord[]>(
        fallbackKey,
        []
      );
      await writeLocalFallback(
        fallbackKey,
        prev.filter((c) => c.id !== id)
      );
      return;
    }
    throw new Error(formatAppError(error));
  }
}

// ─── INTERACTIVE COUPLE GAMES (CONCURRENCY-SAFE) ──────────────────────────────
export async function apiGetGameSessions(
  userId: string,
  partnerId: string
): Promise<GameSessionRecord[]> {
  const coupleKey = getCoupleKey(userId, partnerId);
  const fallbackKey = `boundless_fallback:game_sessions:${coupleKey}`;

  const { data, error } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('couple_key', coupleKey)
    .order('updated_at', { ascending: false })
    .limit(25);

  if (error) {
    if (isMissingSchemaError(error)) {
      return await readLocalFallback<GameSessionRecord[]>(fallbackKey, []);
    }
    throw new Error(formatAppError(error));
  }

  return (data || []) as GameSessionRecord[];
}

export async function apiGetGameSession(
  sessionId: string,
  coupleKey?: string
): Promise<GameSessionRecord | null> {
  const { data, error } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error) && coupleKey) {
      const local = await readLocalFallback<GameSessionRecord[]>(
        `boundless_fallback:game_sessions:${coupleKey}`,
        []
      );
      return local.find((s) => s.id === sessionId) || null;
    }
    throw new Error(formatAppError(error));
  }

  return (data as GameSessionRecord) || null;
}

export async function apiCreateGameSession(params: {
  createdBy: string;
  partnerId: string;
  gameType: InteractiveGameType;
  senderName?: string;
}): Promise<GameSessionRecord> {
  const initial = createInitialGameSession({
    createdBy: params.createdBy,
    partnerId: params.partnerId,
    gameType: params.gameType,
  });
  const fallbackKey = `boundless_fallback:game_sessions:${initial.couple_key}`;

  const { data, error } = await supabase
    .from('game_sessions')
    .insert([
      {
        couple_key: initial.couple_key,
        created_by: initial.created_by,
        partner_id: initial.partner_id,
        game_type: initial.game_type,
        status: initial.status,
        state: initial.state,
        current_turn_user_id: initial.current_turn_user_id,
        winner_id: initial.winner_id,
        round_number: initial.round_number,
      },
    ])
    .select()
    .single();

  let saved: GameSessionRecord;
  if (error) {
    if (!isMissingSchemaError(error)) {
      throw new Error(formatAppError(error));
    }
    saved = initial;
    const prev = await readLocalFallback<GameSessionRecord[]>(fallbackKey, []);
    await writeLocalFallback(fallbackKey, [saved, ...prev]);
  } else {
    saved = data as GameSessionRecord;
  }

  sendNotificationToPartner(
    params.partnerId,
    'Play together',
    `${params.senderName || 'Your partner'} invited you to a round.`,
    {
      type: 'game_invite',
      sessionId: saved.id,
      gameType: saved.game_type,
    }
  ).catch(() => {});

  return saved;
}

async function saveLocalGameSessionFallback(
  session: GameSessionRecord
): Promise<GameSessionRecord> {
  const fallbackKey = `boundless_fallback:game_sessions:${session.couple_key}`;
  const prev = await readLocalFallback<GameSessionRecord[]>(fallbackKey, []);
  const exists = prev.some((s) => s.id === session.id);
  const next = exists
    ? prev.map((s) => (s.id === session.id ? session : s))
    : [session, ...prev];
  await writeLocalFallback(fallbackKey, next);
  return session;
}

export async function apiSubmitHeartsGridMove(
  session: GameSessionRecord<HeartsGridState>,
  userId: string,
  cellIndex: number,
  senderName?: string
): Promise<GameSessionRecord<HeartsGridState>> {
  const nextSession = applyHeartsGridMove(session, userId, cellIndex);

  const { data, error } = await supabase
    .from('game_sessions')
    .update({
      status: nextSession.status,
      state: nextSession.state,
      current_turn_user_id: nextSession.current_turn_user_id,
      winner_id: nextSession.winner_id,
      round_number: nextSession.round_number,
      updated_at: nextSession.updated_at,
    })
    .eq('id', session.id)
    .eq('round_number', session.round_number)
    .eq('current_turn_user_id', userId)
    .select()
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      await saveLocalGameSessionFallback(nextSession);
      return nextSession;
    }
    throw new Error(formatAppError(error));
  }

  if (!data) {
    throw new Error(
      formatAppError(
        new Error('Stale move: your partner already moved on this board.')
      )
    );
  }

  const opponentId =
    userId === session.created_by ? session.partner_id : session.created_by;
  if (opponentId) {
    sendNotificationToPartner(
      opponentId,
      'Hearts & Roses',
      nextSession.status === 'completed'
        ? `${senderName || 'Your partner'} finished the round.`
        : `${senderName || 'Your partner'} placed a mark — your turn.`,
      {
        type: 'game_turn',
        sessionId: session.id,
        gameType: 'hearts_grid',
      }
    ).catch(() => {});
  }

  return data as GameSessionRecord<HeartsGridState>;
}

export async function apiResetHeartsGridRound(
  session: GameSessionRecord<HeartsGridState>,
  startingUserId?: string
): Promise<GameSessionRecord<HeartsGridState>> {
  const nextSession = resetHeartsGridRound(session, startingUserId);

  const { data, error } = await supabase
    .from('game_sessions')
    .update({
      status: nextSession.status,
      state: nextSession.state,
      current_turn_user_id: nextSession.current_turn_user_id,
      winner_id: null,
      round_number: nextSession.round_number,
      updated_at: nextSession.updated_at,
    })
    .eq('id', session.id)
    .eq('round_number', session.round_number)
    .select()
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      await saveLocalGameSessionFallback(nextSession);
      return nextSession;
    }
    throw new Error(formatAppError(error));
  }

  if (!data) {
    const latest = await apiGetGameSession(session.id, session.couple_key);
    if (
      latest &&
      latest.state.kind === 'hearts_grid' &&
      latest.round_number > session.round_number &&
      latest.status === 'active' &&
      latest.state.lastMoveIndex === null
    ) {
      return latest as GameSessionRecord<HeartsGridState>;
    }
    throw new Error(
      formatAppError(
        new Error('Stale move: round changed before reset could be saved.')
      )
    );
  }

  return data as GameSessionRecord<HeartsGridState>;
}

export async function apiSubmitQuizRound(
  session: GameSessionRecord<KnowMeQuizState>,
  userId: string,
  userAnswers: Record<string, number>,
  userGuesses: Record<string, number>,
  senderName?: string
): Promise<GameSessionRecord<KnowMeQuizState>> {
  let latest: GameSessionRecord<KnowMeQuizState> = session;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      const refetched = await apiGetGameSession(session.id, session.couple_key);
      if (refetched && refetched.state.kind === 'know_me_quiz') {
        latest = refetched as GameSessionRecord<KnowMeQuizState>;
      }
    }

    const nextState = submitKnowMeQuizAnswers(
      latest.state,
      userId,
      userAnswers,
      userGuesses
    );
    const bothDone =
      nextState.completedUsers.includes(nextState.p1UserId) &&
      nextState.completedUsers.includes(nextState.p2UserId);
    const nowIso = new Date().toISOString();

    const candidate: GameSessionRecord<KnowMeQuizState> = {
      ...latest,
      state: nextState,
      status: bothDone ? 'completed' : 'active',
      round_number: latest.round_number + 1,
      updated_at: nowIso,
    };

    const { data, error } = await supabase
      .from('game_sessions')
      .update({
        state: candidate.state,
        status: candidate.status,
        round_number: candidate.round_number,
        updated_at: candidate.updated_at,
      })
      .eq('id', latest.id)
      .eq('round_number', latest.round_number)
      .select()
      .maybeSingle();

    if (error) {
      if (isMissingSchemaError(error)) {
        const local = await apiGetGameSession(session.id, session.couple_key);
        const mergedState =
          local && local.state.kind === 'know_me_quiz'
            ? (mergeConcurrentGameState(
                local.state,
                candidate.state,
                userId
              ) as KnowMeQuizState)
            : candidate.state;
        const merged: GameSessionRecord<KnowMeQuizState> = {
          ...candidate,
          state: mergedState,
          status:
            mergedState.completedUsers.length >= 2 ? 'completed' : 'active',
        };
        await saveLocalGameSessionFallback(merged);
        return merged;
      }
      throw new Error(formatAppError(error));
    }

    if (data) {
      const opponentId =
        userId === latest.created_by ? latest.partner_id : latest.created_by;
      if (opponentId) {
        sendNotificationToPartner(
          opponentId,
          'Know Me Quiz',
          bothDone
            ? `${senderName || 'Your partner'} finished the quiz — see your score.`
            : `${senderName || 'Your partner'} submitted their answers — your turn.`,
          {
            type: 'game_turn',
            sessionId: latest.id,
            gameType: 'know_me_quiz',
          }
        ).catch(() => {});
      }
      return data as GameSessionRecord<KnowMeQuizState>;
    }
  }

  throw new Error(
    formatAppError(
      new Error('Stale move: could not sync quiz answers concurrently.')
    )
  );
}

export async function apiSubmitThisOrThatChoice(
  session: GameSessionRecord<ThisOrThatState>,
  userId: string,
  userChoices: Record<string, 'A' | 'B'>,
  senderName?: string
): Promise<GameSessionRecord<ThisOrThatState>> {
  let latest: GameSessionRecord<ThisOrThatState> = session;

  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      const refetched = await apiGetGameSession(session.id, session.couple_key);
      if (refetched && refetched.state.kind === 'this_or_that') {
        latest = refetched as GameSessionRecord<ThisOrThatState>;
      }
    }

    const nextState = submitThisOrThatAnswers(latest.state, userId, userChoices);
    const bothDone =
      nextState.completedUsers.includes(nextState.p1UserId) &&
      nextState.completedUsers.includes(nextState.p2UserId);
    const nowIso = new Date().toISOString();

    const candidate: GameSessionRecord<ThisOrThatState> = {
      ...latest,
      state: nextState,
      status: bothDone ? 'completed' : 'active',
      round_number: latest.round_number + 1,
      updated_at: nowIso,
    };

    const { data, error } = await supabase
      .from('game_sessions')
      .update({
        state: candidate.state,
        status: candidate.status,
        round_number: candidate.round_number,
        updated_at: candidate.updated_at,
      })
      .eq('id', latest.id)
      .eq('round_number', latest.round_number)
      .select()
      .maybeSingle();

    if (error) {
      if (isMissingSchemaError(error)) {
        const local = await apiGetGameSession(session.id, session.couple_key);
        const mergedState =
          local && local.state.kind === 'this_or_that'
            ? (mergeConcurrentGameState(
                local.state,
                candidate.state,
                userId
              ) as ThisOrThatState)
            : candidate.state;
        const merged: GameSessionRecord<ThisOrThatState> = {
          ...candidate,
          state: mergedState,
          status:
            mergedState.completedUsers.length >= 2 ? 'completed' : 'active',
        };
        await saveLocalGameSessionFallback(merged);
        return merged;
      }
      throw new Error(formatAppError(error));
    }

    if (data) {
      const opponentId =
        userId === latest.created_by ? latest.partner_id : latest.created_by;
      if (opponentId) {
        sendNotificationToPartner(
          opponentId,
          'This or That',
          bothDone
            ? `${senderName || 'Your partner'} finished the deck — view alignment.`
            : `${senderName || 'Your partner'} picked their preferences.`,
          {
            type: 'game_turn',
            sessionId: latest.id,
            gameType: 'this_or_that',
          }
        ).catch(() => {});
      }
      return data as GameSessionRecord<ThisOrThatState>;
    }
  }

  throw new Error(
    formatAppError(
      new Error('Stale move: could not sync preferences concurrently.')
    )
  );
}

export async function apiSubmitTruthDareTurn(
  session: GameSessionRecord<TruthDareState>,
  userId: string,
  kind: 'truth' | 'dare',
  promptId: string,
  promptText: string,
  responseText: string,
  senderName?: string
): Promise<GameSessionRecord<TruthDareState>> {
  const nextSession = applyTruthDareTurn(
    session,
    userId,
    kind,
    promptId,
    promptText,
    responseText
  );

  const { data, error } = await supabase
    .from('game_sessions')
    .update({
      state: nextSession.state,
      current_turn_user_id: nextSession.current_turn_user_id,
      round_number: nextSession.round_number,
      updated_at: nextSession.updated_at,
    })
    .eq('id', session.id)
    .eq('round_number', session.round_number)
    .eq('current_turn_user_id', userId)
    .select()
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      await saveLocalGameSessionFallback(nextSession);
      return nextSession;
    }
    throw new Error(formatAppError(error));
  }

  if (!data) {
    throw new Error(
      formatAppError(
        new Error('Stale move: turn changed before your response saved.')
      )
    );
  }

  const opponentId =
    userId === session.created_by ? session.partner_id : session.created_by;
  if (opponentId) {
    sendNotificationToPartner(
      opponentId,
      'Truth or Tender Dare',
      `${senderName || 'Your partner'} completed a ${kind} — your turn.`,
      {
        type: 'game_turn',
        sessionId: session.id,
        gameType: 'truth_dare',
      }
    ).catch(() => {});
  }

  return data as GameSessionRecord<TruthDareState>;
}

export function subscribeToGameSessions(
  userId: string,
  partnerId: string,
  onChange: () => void
): () => void {
  if (!userId || !partnerId || userId === 'demo-user-1') return () => {};
  const coupleKey = getCoupleKey(userId, partnerId);

  const channel = supabase
    .channel(`game-sessions:${coupleKey}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'game_sessions',
        filter: `couple_key=eq.${coupleKey}`,
      },
      () => {
        try {
          onChange();
        } catch {
          // ignore listener errors
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
