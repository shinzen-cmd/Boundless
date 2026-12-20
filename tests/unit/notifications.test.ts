import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getRouteForNotification,
  resolveNotificationChannel,
  type BoundlessNotificationType,
} from '../../lib/notificationRouting';

describe('lib/notificationRouting — channels & deep-link routing', () => {
  const cases: {
    type: BoundlessNotificationType;
    channel: string;
    pathname: string;
    params?: Record<string, string>;
    extraData?: Record<string, string>;
  }[] = [
    { type: 'message', channel: 'messages', pathname: '/(tabs)/chat' },
    { type: 'chat', channel: 'messages', pathname: '/(tabs)/chat' },
    { type: 'ping', channel: 'heartbeat', pathname: '/heartbeat' },
    { type: 'status', channel: 'moments', pathname: '/(tabs)/home' },
    { type: 'like', channel: 'moments', pathname: '/(tabs)/home' },
    { type: 'mood', channel: 'moments', pathname: '/(tabs)/home' },
    { type: 'daily_question', channel: 'rituals', pathname: '/(tabs)/home' },
    { type: 'daily_checkin', channel: 'rituals', pathname: '/(tabs)/home' },
    { type: 'streak_milestone', channel: 'rituals', pathname: '/(tabs)/home' },
    {
      type: 'love_jar',
      channel: 'letters',
      pathname: '/(tabs)/memories',
      params: { section: 'letters' },
    },
    {
      type: 'shared_album',
      channel: 'letters',
      pathname: '/(tabs)/memories',
      params: { section: 'album' },
    },
    { type: 'bucket_list', channel: 'rituals', pathname: '/bucketlist' },
    {
      type: 'game_invite',
      channel: 'games',
      pathname: '/play',
      extraData: { sessionId: 'sess-123', gameType: 'hearts_grid' },
      params: { sessionId: 'sess-123', gameType: 'hearts_grid' },
    },
    {
      type: 'game_turn',
      channel: 'games',
      pathname: '/play',
      extraData: { sessionId: 'sess-456', gameType: 'truth_dare' },
      params: { sessionId: 'sess-456', gameType: 'truth_dare' },
    },
    { type: 'reunion_reminder', channel: 'rituals', pathname: '/(tabs)/home' },
  ];

  it('covers all 15 BoundlessNotificationType variants cleanly', () => {
    assert.equal(cases.length, 15);
    for (const tc of cases) {
      assert.equal(resolveNotificationChannel(tc.type), tc.channel);

      const data = { type: tc.type, ...(tc.extraData || {}) };
      // Shape 1: direct data object
      const r1 = getRouteForNotification(data);
      assert.deepEqual(r1, tc.params ? { pathname: tc.pathname, params: tc.params } : { pathname: tc.pathname });

      // Shape 2: Expo NotificationResponse object
      const r2 = getRouteForNotification({
        notification: { request: { content: { data } } },
      });
      assert.deepEqual(r2, r1);

      // Shape 3: Expo Notification object
      const r3 = getRouteForNotification({
        request: { content: { data } },
      });
      assert.deepEqual(r3, r1);
    }
  });

  it('falls back safely on unknown or empty notification payloads', () => {
    assert.equal(resolveNotificationChannel(undefined), 'default');
    assert.equal(resolveNotificationChannel('unknown_event'), 'default');
    assert.equal(getRouteForNotification(null), null);
    assert.equal(getRouteForNotification({}), null);
    assert.equal(getRouteForNotification({ type: 'unknown_event' }), null);
  });
});
