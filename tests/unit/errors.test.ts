import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAppError,
  formatAppError,
  formatSupabaseError,
  isMissingSchemaError,
  type ErrorCategory,
} from '../../lib/errors';

function assertSafeUserMessage(msg: string) {
  assert.ok(msg.length > 0, 'Formatted message must not be empty');
  assert.ok(
    msg.length <= 140,
    `Formatted message exceeds 140 chars (${msg.length}): "${msg}"`
  );
  assert.doesNotMatch(msg, /PGRST\d+/i, `Must not leak PGRST code: "${msg}"`);
  assert.doesNotMatch(
    msg,
    /\b(SELECT|INSERT|UPDATE|DELETE)\b.*\b(FROM|INTO|WHERE|SET)\b/i,
    `Must not leak raw SQL: "${msg}"`
  );
  assert.doesNotMatch(
    msg,
    /\bat\s+[A-Za-z0-9_$.]+\s*\(/,
    `Must not leak stack frames: "${msg}"`
  );
  assert.ok(
    !msg.startsWith('{') && !msg.startsWith('['),
    `Must not leak raw JSON: "${msg}"`
  );
}

describe('lib/errors — centralized error formatting', () => {
  const categoryCases: {
    label: string;
    input: unknown;
    context?: string;
    expectedCategory: ErrorCategory;
    expectedRetryable: boolean;
  }[] = [
    {
      label: 'network fetch failure',
      input: new Error('TypeError: Failed to fetch'),
      expectedCategory: 'network',
      expectedRetryable: true,
    },
    {
      label: 'network request failed',
      input: { message: 'Network request failed' },
      expectedCategory: 'network',
      expectedRetryable: true,
    },
    {
      label: 'DNS ENOTFOUND',
      input: 'getaddrinfo ENOTFOUND vlrsekmshmbvnvvyxlad.supabase.co',
      expectedCategory: 'network',
      expectedRetryable: true,
    },
    {
      label: 'connection timeout',
      input: new Error('Request aborted due to timeout'),
      expectedCategory: 'network',
      expectedRetryable: true,
    },
    {
      label: 'realtime channel error',
      input: { message: 'CHANNEL_ERROR on room-1' },
      expectedCategory: 'realtime',
      expectedRetryable: true,
    },
    {
      label: 'realtime websocket timed out',
      input: 'Realtime subscription TIMED_OUT',
      expectedCategory: 'realtime',
      expectedRetryable: true,
    },
    {
      label: 'auth invalid otp',
      input: { code: 'otp_expired', message: 'Token has expired or is invalid' },
      expectedCategory: 'auth',
      expectedRetryable: true,
    },
    {
      label: 'auth rate limit 429',
      input: { status: 429, message: 'For security purposes, you can only request this after 60 seconds' },
      expectedCategory: 'auth',
      expectedRetryable: true,
    },
    {
      label: 'auth provider disabled',
      input: { message: 'Unsupported provider: provider is not enabled' },
      expectedCategory: 'auth',
      expectedRetryable: false,
    },
    {
      label: 'auth cancelled oauth',
      input: 'access_denied: user cancelled login',
      expectedCategory: 'auth',
      expectedRetryable: true,
    },
    {
      label: 'auth invalid login credentials',
      input: { message: 'Invalid login credentials' },
      expectedCategory: 'auth',
      expectedRetryable: true,
    },
    {
      label: 'auth already registered',
      input: { message: 'User already registered' },
      expectedCategory: 'auth',
      expectedRetryable: false,
    },
    {
      label: 'auth email not confirmed',
      input: { message: 'Email not confirmed' },
      expectedCategory: 'auth',
      expectedRetryable: true,
    },
    {
      label: 'auth jwt expired 401',
      input: { status: 401, message: 'JWT expired' },
      expectedCategory: 'auth',
      expectedRetryable: false,
    },
    {
      label: 'database duplicate key 23505',
      input: { code: '23505', message: 'duplicate key value violates unique constraint' },
      expectedCategory: 'database',
      expectedRetryable: false,
    },
    {
      label: 'database foreign key 23503',
      input: { code: '23503', message: 'insert or update on table violates foreign key constraint' },
      expectedCategory: 'database',
      expectedRetryable: true,
    },
    {
      label: 'database RLS 42501',
      input: { code: '42501', message: 'new row violates row-level security policy for table "messages"' },
      expectedCategory: 'database',
      expectedRetryable: false,
    },
    {
      label: 'database PGRST116 missing row',
      input: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' },
      expectedCategory: 'database',
      expectedRetryable: true,
    },
    {
      label: 'database PGRST205 missing table',
      input: { code: 'PGRST205', message: "Could not find the table 'public.game_sessions' in the schema cache" },
      expectedCategory: 'database',
      expectedRetryable: false,
    },
    {
      label: 'database PGRST202 missing RPC',
      input: { code: 'PGRST202', message: 'Could not find the function public.pair_with_code in the schema cache' },
      expectedCategory: 'database',
      expectedRetryable: false,
    },
    {
      label: 'storage payload too large 413',
      input: { statusCode: 413, message: 'Payload too large for bucket photos' },
      expectedCategory: 'storage',
      expectedRetryable: true,
    },
    {
      label: 'storage bucket not found',
      input: { message: 'Bucket not found' },
      expectedCategory: 'storage',
      expectedRetryable: true,
    },
    {
      label: 'permission biometric not enrolled',
      input: new Error('LocalAuthentication: biometric hardware not enrolled'),
      expectedCategory: 'permission',
      expectedRetryable: false,
    },
    {
      label: 'permission camera denied',
      input: new Error('Camera permission was denied by user'),
      expectedCategory: 'permission',
      expectedRetryable: false,
    },
    {
      label: 'media audio recording failed',
      input: new Error('Audio recording failed to start'),
      context: 'media',
      expectedCategory: 'media',
      expectedRetryable: true,
    },
    {
      label: 'crypto key mismatch',
      input: new Error('Invalid X25519 key length for decrypt'),
      expectedCategory: 'crypto',
      expectedRetryable: true,
    },
    {
      label: 'validation invalid email',
      input: { message: 'Unable to validate email address: invalid format' },
      expectedCategory: 'validation',
      expectedRetryable: false,
    },
    {
      label: 'validation pairing rule',
      input: new Error('Cannot pair with yourself. Share this code with your partner instead.'),
      expectedCategory: 'validation',
      expectedRetryable: false,
    },
  ];

  for (const tc of categoryCases) {
    it(`classifies ${tc.label} as "${tc.expectedCategory}"`, () => {
      const result = classifyAppError(tc.input, tc.context);
      assert.equal(result.category, tc.expectedCategory);
      assert.equal(result.retryable, tc.expectedRetryable);
      assertSafeUserMessage(result.message);
      assert.equal(formatAppError(tc.input, tc.context), result.message);
      if (!tc.context) {
        assert.equal(formatSupabaseError(tc.input), result.message);
      }
    });
  }

  it('detects missing schema errors via isMissingSchemaError', () => {
    const missingCases = [
      { code: 'PGRST205', message: "Could not find the table 'public.bucket_list' in the schema cache" },
      { code: 'PGRST202', message: 'Could not find the function public.pair_with_code' },
      { code: 'PGRST204', message: "Could not find the 'expo_push_token' column of 'users' in the schema cache" },
      { code: '42P01', message: 'relation "public.game_sessions" does not exist' },
      { code: '42703', message: 'column users.need_today does not exist' },
    ];
    for (const err of missingCases) {
      assert.equal(isMissingSchemaError(err), true);
    }
    assert.equal(isMissingSchemaError({ code: '23505', message: 'duplicate key' }), false);
    assert.equal(isMissingSchemaError(new Error('Network request failed')), false);
  });

  it('sanitizes raw SQL, PGRST codes, JSON blobs, stack traces, and over-long unknown errors', () => {
    const unsafeInputs: unknown[] = [
      'SELECT * FROM public.users WHERE id = 123',
      { code: 'PGRST999', message: 'PGRST999 internal postgrest syntax error near WHERE' },
      '{"error":"internal_postgres_failure","detail":"relation missing"}',
      'TypeError: Cannot read properties of undefined\n    at submitTurn (app/play.tsx:102:14)',
      'x'.repeat(240),
      null,
      undefined,
      '',
    ];

    for (const unsafe of unsafeInputs) {
      const formatted = formatAppError(unsafe);
      assertSafeUserMessage(formatted);
      assert.equal(formatSupabaseError(unsafe), formatted);
    }
  });
});
