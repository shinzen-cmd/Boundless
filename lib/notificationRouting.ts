export type BoundlessNotificationType =
  | 'message'
  | 'chat'
  | 'ping'
  | 'status'
  | 'like'
  | 'mood'
  | 'daily_question'
  | 'daily_checkin'
  | 'streak_milestone'
  | 'love_jar'
  | 'shared_album'
  | 'bucket_list'
  | 'game_invite'
  | 'game_turn'
  | 'reunion_reminder';

export interface BoundlessNotificationData {
  type: BoundlessNotificationType;
  sessionId?: string;
  postId?: string;
  gameType?: string;
  dateKey?: string;
}

export interface NotificationRouteTarget {
  pathname: string;
  params?: Record<string, string>;
}

export function resolveNotificationChannel(type?: string): string {
  switch (type) {
    case 'ping':
      return 'heartbeat';
    case 'status':
    case 'like':
    case 'mood':
      return 'moments';
    case 'message':
    case 'chat':
      return 'messages';
    case 'love_jar':
    case 'shared_album':
      return 'letters';
    case 'game_invite':
    case 'game_turn':
      return 'games';
    case 'daily_question':
    case 'daily_checkin':
    case 'streak_milestone':
    case 'reunion_reminder':
    case 'bucket_list':
      return 'rituals';
    default:
      return 'default';
  }
}

function extractNotificationData(input: any): Partial<BoundlessNotificationData> | null {
  if (!input || typeof input !== 'object') return null;
  if (input.request?.content?.data) {
    return input.request.content.data;
  }
  if (input.notification?.request?.content?.data) {
    return input.notification.request.content.data;
  }
  if (input.content?.data) {
    return input.content.data;
  }
  if (typeof input.type === 'string') {
    return input as Partial<BoundlessNotificationData>;
  }
  return null;
}

export function getRouteForNotification(
  notification: any
): NotificationRouteTarget | null {
  const data = extractNotificationData(notification);
  const type = data?.type;
  if (!type) return null;

  switch (type) {
    case 'chat':
    case 'message':
      return { pathname: '/(tabs)/chat' };
    case 'love_jar':
      return {
        pathname: '/(tabs)/memories',
        params: { section: 'letters' },
      };
    case 'shared_album':
      return {
        pathname: '/(tabs)/memories',
        params: { section: 'album' },
      };
    case 'ping':
      return { pathname: '/heartbeat' };
    case 'game_invite':
    case 'game_turn': {
      const params: Record<string, string> = {};
      if (data?.sessionId) params.sessionId = String(data.sessionId);
      if (data?.gameType) params.gameType = String(data.gameType);
      return Object.keys(params).length > 0
        ? { pathname: '/play', params }
        : { pathname: '/play' };
    }
    case 'bucket_list':
      return { pathname: '/bucketlist' };
    case 'status':
    case 'like':
    case 'mood':
    case 'daily_question':
    case 'daily_checkin':
    case 'streak_milestone':
    case 'reunion_reminder':
      return { pathname: '/(tabs)/home' };
    default:
      return null;
  }
}
