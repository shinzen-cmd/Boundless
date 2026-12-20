export const STREAK_GRACE_PERIOD_HOURS = 4;

export const RITUAL_TYPES = [
  'morning',
  'midday',
  'night',
  'prompt',
  'heartbeat',
  'game',
] as const;

export type RitualType = (typeof RITUAL_TYPES)[number];

export const NEED_TODAY_OPTIONS = [
  'Reassurance',
  'Quality time',
  'Playfulness',
  'Quiet company',
  'Celebration',
] as const;

export type NeedTodayOption = (typeof NEED_TODAY_OPTIONS)[number];

export const LOVE_LANGUAGES = [
  'Words of Affirmation',
  'Quality Time',
  'Thoughtful Gestures',
  'Acts of Care',
  'Physical Closeness',
] as const;

export type LoveLanguageOption = (typeof LOVE_LANGUAGES)[number];

export interface CoupleStreakRecord {
  couple_key: string;
  user_one_id?: string | null;
  user_two_id?: string | null;
  current_streak: number;
  longest_streak: number;
  last_completed_date: string | null;
  grace_expires_at: string | null;
  total_checkins: number;
  updated_at: string;
}

export interface DailyCheckinRecord {
  id: string;
  user_id: string;
  partner_id?: string | null;
  date_key: string;
  ritual_type: RitualType;
  mood?: string | null;
  need_today?: string | null;
  note?: string | null;
  created_at: string;
}

export interface CoupleCountdownRecord {
  id: string;
  user_id: string;
  partner_id?: string | null;
  title: string;
  target_date: string;
  category: string;
  created_at: string;
}

export interface DailyCompletionSummary {
  dateKey: string;
  checkinDone: boolean;
  promptDone: boolean;
  pulseOrPlayDone: boolean;
  completedCount: number;
  partnerCheckedIn: boolean;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCoupleKey(
  userId: string,
  partnerId?: string | null
): string {
  if (!partnerId) return userId;
  return [userId, partnerId].sort().join('_');
}

function parseDateKeyParts(dateKey: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return [year, month, day];
}

export function diffDateKeysDays(prevKey: string, nextKey: string): number {
  const prevParts = parseDateKeyParts(prevKey);
  const nextParts = parseDateKeyParts(nextKey);
  if (!prevParts || !nextParts) return 0;
  const prevUtc = Date.UTC(prevParts[0], prevParts[1] - 1, prevParts[2]);
  const nextUtc = Date.UTC(nextParts[0], nextParts[1] - 1, nextParts[2]);
  return Math.round((nextUtc - prevUtc) / 86400000);
}

function computeGraceExpiresAt(todayKey: string, now: Date): string {
  const parts = parseDateKeyParts(todayKey);
  if (!parts) {
    return new Date(now.getTime() + (24 + STREAK_GRACE_PERIOD_HOURS) * 3600000).toISOString();
  }
  const [y, m, d] = parts;
  const usesUtcKey =
    now.toISOString().slice(0, 10) === todayKey &&
    getLocalDateKey(now) !== todayKey;

  if (usesUtcKey) {
    return new Date(
      Date.UTC(y, m - 1, d + 2, STREAK_GRACE_PERIOD_HOURS, 0, 0, 0)
    ).toISOString();
  }
  return new Date(
    y,
    m - 1,
    d + 2,
    STREAK_GRACE_PERIOD_HOURS,
    0,
    0,
    0
  ).toISOString();
}

export function computeStreakUpdate(
  prevStreak: Partial<CoupleStreakRecord> | null | undefined,
  todayKey: string,
  now: Date = new Date()
): CoupleStreakRecord {
  const coupleKey = prevStreak?.couple_key || 'local';
  const prevCurrent = Math.max(0, Number(prevStreak?.current_streak || 0));
  const prevLongest = Math.max(0, Number(prevStreak?.longest_streak || 0));
  const prevTotal = Math.max(0, Number(prevStreak?.total_checkins || 0));
  const lastDate = prevStreak?.last_completed_date || null;
  const graceExpiresAt = computeGraceExpiresAt(todayKey, now);
  const nowIso = now.toISOString();

  if (!lastDate || prevCurrent === 0) {
    return {
      couple_key: coupleKey,
      user_one_id: prevStreak?.user_one_id ?? null,
      user_two_id: prevStreak?.user_two_id ?? null,
      current_streak: 1,
      longest_streak: Math.max(prevLongest, 1),
      last_completed_date: todayKey,
      grace_expires_at: graceExpiresAt,
      total_checkins: prevTotal + 1,
      updated_at: nowIso,
    };
  }

  const dayDiff = diffDateKeysDays(lastDate, todayKey);

  // Same day: idempotent (does not double-increment current_streak)
  if (dayDiff === 0) {
    const keptStreak = Math.max(1, prevCurrent);
    return {
      couple_key: coupleKey,
      user_one_id: prevStreak?.user_one_id ?? null,
      user_two_id: prevStreak?.user_two_id ?? null,
      current_streak: keptStreak,
      longest_streak: Math.max(prevLongest, keptStreak),
      last_completed_date: lastDate,
      grace_expires_at: prevStreak?.grace_expires_at || graceExpiresAt,
      total_checkins: Math.max(1, prevTotal),
      updated_at: prevStreak?.updated_at || nowIso,
    };
  }

  // Older date than last completed (out-of-order clock)
  if (dayDiff < 0) {
    return {
      couple_key: coupleKey,
      user_one_id: prevStreak?.user_one_id ?? null,
      user_two_id: prevStreak?.user_two_id ?? null,
      current_streak: prevCurrent,
      longest_streak: prevLongest,
      last_completed_date: lastDate,
      grace_expires_at: prevStreak?.grace_expires_at ?? null,
      total_checkins: prevTotal,
      updated_at: prevStreak?.updated_at || nowIso,
    };
  }

  // Yesterday
  if (dayDiff === 1) {
    const nextStreak = prevCurrent + 1;
    return {
      couple_key: coupleKey,
      user_one_id: prevStreak?.user_one_id ?? null,
      user_two_id: prevStreak?.user_two_id ?? null,
      current_streak: nextStreak,
      longest_streak: Math.max(prevLongest, nextStreak),
      last_completed_date: todayKey,
      grace_expires_at: graceExpiresAt,
      total_checkins: prevTotal + 1,
      updated_at: nowIso,
    };
  }

  // Within grace period (up to STREAK_GRACE_PERIOD_HOURS past midnight of day + 1)
  if (dayDiff === 2) {
    const prevGraceMs = prevStreak?.grace_expires_at
      ? Date.parse(prevStreak.grace_expires_at)
      : NaN;
    const withinStoredGrace =
      !Number.isNaN(prevGraceMs) && now.getTime() <= prevGraceMs;
    const withinClockGrace =
      Number.isNaN(prevGraceMs) && now.getHours() < STREAK_GRACE_PERIOD_HOURS;

    if (withinStoredGrace || withinClockGrace) {
      const nextStreak = prevCurrent + 1;
      return {
        couple_key: coupleKey,
        user_one_id: prevStreak?.user_one_id ?? null,
        user_two_id: prevStreak?.user_two_id ?? null,
        current_streak: nextStreak,
        longest_streak: Math.max(prevLongest, nextStreak),
        last_completed_date: todayKey,
        grace_expires_at: graceExpiresAt,
        total_checkins: prevTotal + 1,
        updated_at: nowIso,
      };
    }
  }

  // Gap exceeded yesterday + grace period -> reset streak to 1
  return {
    couple_key: coupleKey,
    user_one_id: prevStreak?.user_one_id ?? null,
    user_two_id: prevStreak?.user_two_id ?? null,
    current_streak: 1,
    longest_streak: Math.max(prevLongest, 1),
    last_completed_date: todayKey,
    grace_expires_at: graceExpiresAt,
    total_checkins: prevTotal + 1,
    updated_at: nowIso,
  };
}

export function computeDailyCompletionSummary(
  checkins: DailyCheckinRecord[],
  userId: string,
  partnerId?: string | null,
  dateKey: string = getLocalDateKey()
): DailyCompletionSummary {
  const todays = checkins.filter((c) => c.date_key === dateKey);
  const mine = todays.filter((c) => c.user_id === userId);
  const partner = partnerId
    ? todays.filter((c) => c.user_id === partnerId)
    : [];

  const checkinDone = mine.some(
    (c) =>
      c.ritual_type === 'morning' ||
      c.ritual_type === 'midday' ||
      c.ritual_type === 'night'
  );
  const promptDone = mine.some((c) => c.ritual_type === 'prompt');
  const pulseOrPlayDone = mine.some(
    (c) => c.ritual_type === 'heartbeat' || c.ritual_type === 'game'
  );

  const completedCount =
    (checkinDone ? 1 : 0) + (promptDone ? 1 : 0) + (pulseOrPlayDone ? 1 : 0);

  return {
    dateKey,
    checkinDone,
    promptDone,
    pulseOrPlayDone,
    completedCount,
    partnerCheckedIn: partner.length > 0,
  };
}
