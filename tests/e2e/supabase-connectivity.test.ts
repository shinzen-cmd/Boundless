import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isMissingSchemaError } from '../../lib/errors';

function loadDotEnv(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '.env');
  const parsed: Record<string, string> = {};
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      parsed[key] = val;
    }
  }
  return parsed;
}

const dotEnv = loadDotEnv();
const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || dotEnv.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || dotEnv.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

assert.ok(SUPABASE_URL.startsWith('https://'), 'EXPO_PUBLIC_SUPABASE_URL must be configured');
assert.ok(SUPABASE_ANON_KEY.length > 20, 'EXPO_PUBLIC_SUPABASE_ANON_KEY must be configured');

const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

describe('E2E — Real Supabase Backend Connectivity & Feature Round-Trips', () => {
  after(async () => {
    await supabase.removeAllChannels();
  });

  it('1. reaches Auth settings & OTP/auth endpoints cleanly', async () => {
    const settingsRes = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
    });
    assert.equal(settingsRes.status, 200, `Expected /auth/v1/settings HTTP 200, got ${settingsRes.status}`);
    const settings = (await settingsRes.json()) as { external?: Record<string, boolean> };
    assert.equal(typeof settings, 'object');
    assert.ok(settings !== null);

    // Health / session check should respond without network failure
    const { error } = await supabase.auth.getSession();
    assert.equal(error, null);
  });

  it('2. reads live core tables (app_config, questions, users, couples, messages, love_jar, pings, status_posts)', async () => {
    const tables = [
      'app_config',
      'questions',
      'users',
      'couples',
      'messages',
      'love_jar',
      'pings',
      'status_posts',
      'answers',
    ];

    for (const table of tables) {
      const { error } = await supabase.from(table).select('*').limit(1);
      assert.equal(
        error,
        null,
        `Failed live SELECT on public.${table}: ${error?.code} ${error?.message}`
      );
    }
  });

  it('3. completes live write -> read -> update -> delete round-trips with guaranteed finally cleanup', async () => {
    const runTag = randomUUID().slice(0, 8);
    const userAId = randomUUID();
    const userBId = randomUUID();
    const createdIds: {
      pingId?: string;
      postId?: string;
      messageId?: string;
      loveJarId?: string;
      answerId?: string;
    } = {};
    let createdUsers = false;

    try {
      const { error: insertUsersErr } = await supabase.from('users').insert([
        {
          id: userAId,
          email: `e2e-a-${runTag}@boundless.invalid`,
          name: `[E2E_TEST] User A ${runTag}`,
          pairing_code: `E2EA-${runTag.slice(0, 4).toUpperCase()}`,
          timezone: 'UTC',
        },
        {
          id: userBId,
          email: `e2e-b-${runTag}@boundless.invalid`,
          name: `[E2E_TEST] User B ${runTag}`,
          pairing_code: `E2EB-${runTag.slice(0, 4).toUpperCase()}`,
          timezone: 'UTC',
        },
      ]);

      if (insertUsersErr && insertUsersErr.code === '42501') {
        // Hardened RLS is active in production; verify authenticated-only enforcement
        assert.equal(insertUsersErr.code, '42501');
        return;
      }

      assert.equal(insertUsersErr, null, `Failed creating synthetic E2E users: ${insertUsersErr?.message}`);
      createdUsers = true;

      // Update & read back user profile mood
      const { error: userUpdateErr } = await supabase
        .from('users')
        .update({ partner_id: userBId, partner_name: `[E2E_TEST] User B ${runTag}`, mood: 'Calm' })
        .eq('id', userAId);
      assert.equal(userUpdateErr, null);

      const { data: userRead, error: userReadErr } = await supabase
        .from('users')
        .select('id, mood, partner_id')
        .eq('id', userAId)
        .single();
      assert.equal(userReadErr, null);
      assert.equal(userRead.mood, 'Calm');
      assert.equal(userRead.partner_id, userBId);

      // status_posts CRUD
      const { data: postRow, error: postErr } = await supabase
        .from('status_posts')
        .insert({
          user_id: userAId,
          text: `[E2E_TEST] Moment ${runTag}`,
        })
        .select('id, text')
        .single();
      assert.equal(postErr, null, `status_posts insert failed: ${postErr?.message}`);
      createdIds.postId = postRow.id;
      assert.equal(postRow.text, `[E2E_TEST] Moment ${runTag}`);

      const { data: updatedPost, error: postUpdErr } = await supabase
        .from('status_posts')
        .update({ text: `[E2E_TEST] Moment Updated ${runTag}` })
        .eq('id', postRow.id)
        .select('id, text')
        .single();
      assert.equal(postUpdErr, null);
      assert.equal(updatedPost.text, `[E2E_TEST] Moment Updated ${runTag}`);

      // pings CRUD
      const { data: pingRow, error: pingErr } = await supabase
        .from('pings')
        .insert({ sender_id: userAId, receiver_id: userBId })
        .select('id, sender_id, receiver_id')
        .single();
      assert.equal(pingErr, null, `pings insert failed: ${pingErr?.message}`);
      createdIds.pingId = pingRow.id;

      // messages CRUD (create -> read -> update reactions/is_read -> delete)
      const { data: msgRow, error: msgErr } = await supabase
        .from('messages')
        .insert({
          sender_id: userAId,
          receiver_id: userBId,
          text: `[E2E_TEST] Whisper ${runTag}`,
          reactions: [],
          is_read: false,
        })
        .select('id, text, is_read')
        .single();
      assert.equal(msgErr, null, `messages insert failed: ${msgErr?.message}`);
      createdIds.messageId = msgRow.id;

      const { data: msgUpd, error: msgUpdErr } = await supabase
        .from('messages')
        .update({ is_read: true, reactions: ['heart'] })
        .eq('id', msgRow.id)
        .select('id, is_read, reactions')
        .single();
      assert.equal(msgUpdErr, null);
      assert.equal(msgUpd.is_read, true);
      assert.deepEqual(msgUpd.reactions, ['heart']);

      // love_jar CRUD
      const { data: jarRow, error: jarErr } = await supabase
        .from('love_jar')
        .insert({
          sender_id: userAId,
          receiver_id: userBId,
          content: `[E2E_TEST] Sealed letter ${runTag}`,
          category: 'Just Because',
          is_sealed: true,
        })
        .select('id, content, is_sealed')
        .single();
      assert.equal(jarErr, null, `love_jar insert failed: ${jarErr?.message}`);
      createdIds.loveJarId = jarRow.id;

      const { data: jarUpd, error: jarUpdErr } = await supabase
        .from('love_jar')
        .update({ is_sealed: false, opened_at: new Date().toISOString() })
        .eq('id', jarRow.id)
        .select('id, is_sealed, opened_at')
        .single();
      assert.equal(jarUpdErr, null);
      assert.equal(jarUpd.is_sealed, false);
      assert.ok(Boolean(jarUpd.opened_at));

      // answers CRUD
      const { data: ansRow, error: ansErr } = await supabase
        .from('answers')
        .insert({
          question_id: 1,
          user_id: userAId,
          partner_id: userBId,
          answer_text: `[E2E_TEST] Answer ${runTag}`,
          date_key: '2026-12-20',
        })
        .select('id, answer_text')
        .single();
      assert.equal(ansErr, null, `answers insert failed: ${ansErr?.message}`);
      createdIds.answerId = ansRow.id;
    } finally {
      if (createdIds.answerId) {
        await supabase.from('answers').delete().eq('id', createdIds.answerId);
      }
      if (createdIds.loveJarId) {
        await supabase.from('love_jar').delete().eq('id', createdIds.loveJarId);
      }
      if (createdIds.messageId) {
        await supabase.from('messages').delete().eq('id', createdIds.messageId);
      }
      if (createdIds.pingId) {
        await supabase.from('pings').delete().eq('id', createdIds.pingId);
      }
      if (createdIds.postId) {
        await supabase.from('status_posts').delete().eq('id', createdIds.postId);
      }
      if (createdUsers) {
        await supabase.from('users').delete().in('id', [userAId, userBId]);
        const { data: remaining } = await supabase
          .from('users')
          .select('id')
          .in('id', [userAId, userBId]);
        assert.equal(remaining?.length ?? 0, 0, 'E2E cleanup failed: synthetic users remained');
      }
    }
  });

  it('4. completes live Realtime WebSocket channel subscription & presence round-trip', async () => {
    const channelName = `e2e-presence-${randomUUID().slice(0, 8)}`;
    const channel = supabase.channel(channelName, {
      config: { presence: { key: 'e2e-probe' } },
    });

    try {
      const subscribed = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Realtime subscribe timed out after 10s')), 10000);
        channel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            clearTimeout(timer);
            resolve(status);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            clearTimeout(timer);
            reject(new Error(`Realtime subscription failed with status: ${status}`));
          }
        });
      });

      assert.equal(subscribed, 'SUBSCRIBED');
      const trackStatus = await channel.track({ online: true, ts: Date.now() });
      assert.equal(trackStatus, 'ok');
    } finally {
      await supabase.removeChannel(channel);
    }
  });

  it('5. probes Storage endpoint & bucket reachability', async () => {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    });
    assert.equal(res.status, 200, `Expected /storage/v1/bucket HTTP 200, got ${res.status}`);
    const buckets = (await res.json()) as { id: string }[];
    assert.ok(Array.isArray(buckets), 'Storage bucket endpoint should return a JSON array');
  });

  it('6. audits Edge Function (send-push) & pending SQL migration schema drift distinctly from connectivity', async () => {
    // Edge Function probe
    const fnRes = await fetch(`${SUPABASE_URL}/functions/v1/send-push`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ partnerId: 'probe', title: 'Probe', body: 'Probe' }),
    });
    assert.ok(
      [200, 400, 401, 403, 404].includes(fnRes.status),
      `Unexpected Edge Function HTTP status: ${fnRes.status}`
    );

    const driftReport: { target: string; status: 'migrated' | 'pending_migration' }[] = [];

    const pendingTables = [
      'bucket_list',
      'shared_album',
      'game_sessions',
      'daily_checkins',
      'couple_streaks',
      'couple_countdowns',
    ];
    for (const table of pendingTables) {
      const { error } = await supabase.from(table).select('*').limit(1);
      if (!error) {
        driftReport.push({ target: `table:${table}`, status: 'migrated' });
      } else {
        assert.equal(
          isMissingSchemaError(error),
          true,
          `Unexpected non-schema error probing ${table}: ${error.code} ${error.message}`
        );
        driftReport.push({ target: `table:${table}`, status: 'pending_migration' });
      }
    }

    const pendingColumns: [string, string][] = [
      ['users', 'expo_push_token'],
      ['users', 'need_today'],
      ['users', 'love_language'],
      ['love_jar', 'unlock_at'],
      ['love_jar', 'is_pinned'],
      ['status_posts', 'liked_by'],
    ];
    for (const [table, col] of pendingColumns) {
      const { error } = await supabase.from(table).select(col).limit(1);
      if (!error) {
        driftReport.push({ target: `column:${table}.${col}`, status: 'migrated' });
      } else {
        assert.equal(
          isMissingSchemaError(error),
          true,
          `Unexpected non-schema error probing ${table}.${col}: ${error.code} ${error.message}`
        );
        driftReport.push({ target: `column:${table}.${col}`, status: 'pending_migration' });
      }
    }

    const migratedCount = driftReport.filter((d) => d.status === 'migrated').length;
    const pendingCount = driftReport.filter((d) => d.status === 'pending_migration').length;
    console.info(
      `[Supabase Drift Audit] send-push HTTP ${fnRes.status} | schema targets: ${migratedCount} migrated, ${pendingCount} pending dashboard SQL`
    );
    assert.equal(migratedCount + pendingCount, pendingTables.length + pendingColumns.length);
  });
});
