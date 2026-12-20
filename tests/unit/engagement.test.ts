import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOVE_LANGUAGES,
  NEED_TODAY_OPTIONS,
  RITUAL_TYPES,
  STREAK_GRACE_PERIOD_HOURS,
  computeDailyCompletionSummary,
  computeStreakUpdate,
  diffDateKeysDays,
  getCoupleKey,
  getLocalDateKey,
  type DailyCheckinRecord,
} from '../../lib/engagement/streaks';

describe('lib/engagement/streaks — daily streaks & rituals', () => {
  it('defines canonical need-today options, love languages, and ritual types', () => {
    assert.equal(STREAK_GRACE_PERIOD_HOURS, 4);
    assert.ok(NEED_TODAY_OPTIONS.includes('Reassurance'));
    assert.ok(NEED_TODAY_OPTIONS.includes('Quality time'));
    assert.equal(NEED_TODAY_OPTIONS.length, 5);
    assert.ok(LOVE_LANGUAGES.includes('Words of Affirmation'));
    assert.ok(LOVE_LANGUAGES.includes('Quality Time'));
    assert.equal(LOVE_LANGUAGES.length, 5);
    assert.deepEqual([...RITUAL_TYPES], ['morning', 'midday', 'night', 'prompt', 'heartbeat', 'game']);
    assert.equal(getCoupleKey('u2', 'u1'), 'u1_u2');
    assert.equal(getCoupleKey('u1', null), 'u1');
    assert.equal(diffDateKeysDays('2026-12-19', '2026-12-20'), 1);
  });

  it('starts a streak, stays idempotent same-day, and increments next-day', () => {
    const day1 = new Date('2026-12-18T10:00:00.000Z');
    const s1 = computeStreakUpdate({ couple_key: 'u1_u2' }, '2026-12-18', day1);
    assert.equal(s1.current_streak, 1);
    assert.equal(s1.longest_streak, 1);
    assert.equal(s1.total_checkins, 1);
    assert.equal(s1.last_completed_date, '2026-12-18');

    // Same-day repeat is idempotent
    const sameDay = computeStreakUpdate(s1, '2026-12-18', new Date('2026-12-18T21:00:00.000Z'));
    assert.equal(sameDay.current_streak, 1);
    assert.equal(sameDay.total_checkins, 1);

    // Next-day increments streak and longest_streak
    const s2 = computeStreakUpdate(sameDay, '2026-12-19', new Date('2026-12-19T09:00:00.000Z'));
    assert.equal(s2.current_streak, 2);
    assert.equal(s2.longest_streak, 2);
    assert.equal(s2.total_checkins, 2);
  });

  it('honors the 4-hour midnight grace period and resets after longer gaps', () => {
    // Completed on local Dec 18 -> grace expires local Dec 20 at 04:00
    const day1 = new Date(2026, 11, 18, 15, 0, 0);
    const s1 = computeStreakUpdate(
      { couple_key: 'u1_u2', current_streak: 4, longest_streak: 6, last_completed_date: '2026-12-17', total_checkins: 4 },
      '2026-12-18',
      day1
    );
    assert.equal(s1.current_streak, 5);
    assert.equal(s1.longest_streak, 6);

    // Within 4-hour grace window past Dec 19 midnight (Dec 20 at 03:30 local)
    const withinGrace = new Date(2026, 11, 20, 3, 30, 0);
    const sGrace = computeStreakUpdate(s1, '2026-12-20', withinGrace);
    assert.equal(sGrace.current_streak, 6);
    assert.equal(sGrace.longest_streak, 6);

    // Past grace window (Dec 20 at 05:30 local when last completed was Dec 18)
    const pastGrace = new Date(2026, 11, 20, 5, 30, 0);
    const sReset = computeStreakUpdate(s1, '2026-12-20', pastGrace);
    assert.equal(sReset.current_streak, 1);
    assert.equal(sReset.longest_streak, 6);

    // Multi-day gap resets current_streak while preserving longest_streak
    const farLater = computeStreakUpdate(sGrace, '2026-12-25', new Date(2026, 11, 25, 12, 0, 0));
    assert.equal(farLater.current_streak, 1);
    assert.equal(farLater.longest_streak, 6);
  });

  it('computes daily completion summary across check-in, prompt, pulse/play, and partner status', () => {
    const todayKey = getLocalDateKey(new Date('2026-12-20T12:00:00'));
    const checkins: DailyCheckinRecord[] = [
      {
        id: 'c1',
        user_id: 'u1',
        partner_id: 'u2',
        date_key: todayKey,
        ritual_type: 'morning',
        created_at: '2026-12-20T08:00:00.000Z',
      },
      {
        id: 'c2',
        user_id: 'u1',
        partner_id: 'u2',
        date_key: todayKey,
        ritual_type: 'prompt',
        created_at: '2026-12-20T09:00:00.000Z',
      },
      {
        id: 'c3',
        user_id: 'u1',
        partner_id: 'u2',
        date_key: todayKey,
        ritual_type: 'game',
        created_at: '2026-12-20T11:00:00.000Z',
      },
      {
        id: 'c4',
        user_id: 'u2',
        partner_id: 'u1',
        date_key: todayKey,
        ritual_type: 'night',
        created_at: '2026-12-20T21:00:00.000Z',
      },
    ];

    const summary = computeDailyCompletionSummary(checkins, 'u1', 'u2', todayKey);
    assert.equal(summary.checkinDone, true);
    assert.equal(summary.promptDone, true);
    assert.equal(summary.pulseOrPlayDone, true);
    assert.equal(summary.completedCount, 3);
    assert.equal(summary.partnerCheckedIn, true);
  });
});
