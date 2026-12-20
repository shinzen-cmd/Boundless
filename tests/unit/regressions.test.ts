import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAppError,
  formatAppError,
} from '../../lib/errors';
import {
  computeStreakUpdate,
  getLocalDateKey,
} from '../../lib/engagement/streaks';
import {
  createInitialGameState,
  pickTruthOrDarePrompt,
  type TruthDareState,
} from '../../lib/games/engine';

describe('Gate 2 regression suite — reproducible boundary & edge-case bugs', () => {
  describe('lib/errors — malformed inputs, Postgres 22P02 / PGRST301, and Error.cause', () => {
    it('does not throw when err.message has null prototype or throwing toString', () => {
      const nullProtoMsg = { message: Object.create(null) };
      const throwingMsg = {
        message: {
          toString() {
            throw new Error('msg.toString exploded');
          },
        },
      };

      assert.doesNotThrow(() => formatAppError(nullProtoMsg));
      assert.doesNotThrow(() => formatAppError(throwingMsg));

      const f1 = formatAppError(nullProtoMsg);
      const f2 = formatAppError(throwingMsg);
      assert.ok(f1.length > 0 && f1.length <= 140);
      assert.ok(f2.length > 0 && f2.length <= 140);
    });

    it('sanitizes Postgres 22P02 invalid input syntax and PGRST301 JWS errors', () => {
      // Reproduced live against Supabase: .eq('id', 'not-a-uuid') returns code 22P02
      const pg22p02 = {
        code: '22P02',
        details: null,
        hint: null,
        message: 'invalid input syntax for type uuid: "not-a-uuid"',
      };
      const formatted22p02 = formatAppError(pg22p02);
      assert.doesNotMatch(
        formatted22p02,
        /invalid input syntax for type uuid/i,
        `Must not expose raw Postgres 22P02 syntax error: "${formatted22p02}"`
      );

      const pgrst301 = {
        code: 'PGRST301',
        message: 'JWSError JWSInvalidSignature',
      };
      const classified301 = classifyAppError(pgrst301);
      assert.equal(classified301.category, 'auth');
      assert.doesNotMatch(
        classified301.message,
        /JWSError|JWSInvalidSignature|PGRST/i,
        `Must not expose raw PGRST301/JWS error: "${classified301.message}"`
      );
    });

    it('inspects Error.cause when outer Error message is generic', () => {
      const wrappedNetwork = new Error('Operation failed', {
        cause: new Error('Failed to fetch'),
      });
      const res = classifyAppError(wrappedNetwork);
      assert.equal(res.category, 'network');
      assert.equal(res.retryable, true);
    });
  });

  describe('lib/engagement/streaks — grace-period timezone & non-UTC evening check-in', () => {
    it('does not grant false 4h grace when local evening hour is >= 4 even if UTC hour is < 4', () => {
      // Simulate UTC-8 at 2026-12-20 18:00 local (14 hours past 04:00 AM grace),
      // which is 2026-12-21T02:00:00.000Z (utcHour = 2 < 4).
      class MockUtcMinus8EveningDate extends Date {
        constructor() {
          super('2026-12-21T02:00:00.000Z');
        }
        override getFullYear() {
          return 2026;
        }
        override getMonth() {
          return 11; // December
        }
        override getDate() {
          return 20;
        }
        override getHours() {
          return 18;
        }
        override getUTCHours() {
          return 2;
        }
      }

      const now = new MockUtcMinus8EveningDate();
      const todayKey = getLocalDateKey(now);
      assert.equal(todayKey, '2026-12-20');

      const res = computeStreakUpdate(
        {
          couple_key: 'u1_u2',
          current_streak: 5,
          longest_streak: 5,
          last_completed_date: '2026-12-18',
          grace_expires_at: null,
          total_checkins: 5,
        },
        todayKey,
        now
      );

      assert.equal(
        res.current_streak,
        1,
        `Expected streak reset to 1 at 18:00 local (14h past 04:00 grace), got ${res.current_streak}`
      );
    });
  });

  describe('lib/games/engine — non-finite seeds in Truth or Tender Dare', () => {
    it('pickTruthOrDarePrompt always returns a valid prompt for NaN and Infinity seeds', () => {
      const tdState = createInitialGameState(
        'truth_dare',
        'u1',
        'u2'
      ) as TruthDareState;

      for (const badSeed of [NaN, Infinity, -Infinity]) {
        const prompt = pickTruthOrDarePrompt(tdState, 'truth', badSeed);
        assert.ok(
          prompt && typeof prompt.id === 'string' && prompt.prompt.length > 0,
          `pickTruthOrDarePrompt returned invalid value for seed=${String(badSeed)}: ${String(prompt)}`
        );
      }
    });
  });
});
