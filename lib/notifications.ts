import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { supabase } from './supabase/client';
import { parseMessagePayload } from '../utils/messagePayload';
import { formatAppError, isMissingSchemaError } from './errors';
import {
  BoundlessNotificationData,
  BoundlessNotificationType,
  NotificationRouteTarget,
  getRouteForNotification,
  resolveNotificationChannel,
} from './notificationRouting';

export {
  getRouteForNotification,
  resolveNotificationChannel,
};
export type {
  BoundlessNotificationData,
  BoundlessNotificationType,
  NotificationRouteTarget,
};

const FALLBACK_EAS_PROJECT_ID = '64db1c43-7bdc-45cf-88b9-217fae12db0d';

const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const isUnsupportedNotifEnv =
  Platform.OS === 'web' || (Platform.OS === 'android' && isExpoGo);

const sessionSyncListeners = new Set<() => void>();
const recentAlertIds = new Map<string, number>();

export function subscribeToSessionSync(listener: () => void): () => void {
  sessionSyncListeners.add(listener);
  return () => {
    sessionSyncListeners.delete(listener);
  };
}

export function notifySessionUpdated(): void {
  sessionSyncListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function shouldEmitRealtimeAlert(key: string): boolean {
  const now = Date.now();
  const prev = recentAlertIds.get(key);
  if (prev && now - prev < 5000) return false;
  recentAlertIds.set(key, now);
  if (recentAlertIds.size > 100) {
    for (const [k, ts] of recentAlertIds.entries()) {
      if (now - ts > 30000) recentAlertIds.delete(k);
    }
  }
  return true;
}

let Notifications: any = null;
if (!isUnsupportedNotifEnv) {
  try {
    Notifications = require('expo-notifications');
    Notifications?.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (e) {
    console.warn(
      '[Notifications] Could not load expo-notifications:',
      formatAppError(e)
    );
  }
}

export async function setupAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || !Notifications?.setNotificationChannelAsync) {
    return;
  }
  const rose = '#BD5568';
  await Promise.all([
    Notifications.setNotificationChannelAsync('heartbeat', {
      name: 'Heartbeats',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 120, 130, 260],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 180, 120, 180],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('moments', {
      name: 'Moments',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 140, 200],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('letters', {
      name: 'Letters & Album',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 220],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('games', {
      name: 'Couple Games',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 150, 90, 150],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('rituals', {
      name: 'Daily Rituals & Milestones',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180],
      lightColor: rose,
    }),
    Notifications.setNotificationChannelAsync('default', {
      name: 'General',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: rose,
    }),
  ]).catch(() => {});
}

/**
 * Register device for Expo Push Notifications and save token to users table.
 */
export async function registerForPushNotificationsAsync(
  userId?: string
): Promise<string | null> {
  if (isUnsupportedNotifEnv || !Notifications) {
    return null;
  }
  let token: string | null = null;

  await setupAndroidNotificationChannels();

  try {
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId ??
      FALLBACK_EAS_PROJECT_ID;
    const pushTokenData = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    token = pushTokenData.data;

    if (userId && userId !== 'demo-user-1' && token) {
      const { error } = await supabase
        .from('users')
        .update({ expo_push_token: token })
        .eq('id', userId);
      if (error && !isMissingSchemaError(error)) {
        console.warn('Push token sync warning:', formatAppError(error));
      }
    }
  } catch (error) {
    console.warn('Error obtaining push token:', formatAppError(error));
  }

  return token;
}

/**
 * Trigger an immediate local alert on mobile using the appropriate dusty-rose channel.
 */
export async function triggerLocalAlert(
  title: string,
  body: string,
  data?: Record<string, any>
): Promise<void> {
  if (isUnsupportedNotifEnv || !Notifications?.scheduleNotificationAsync) {
    return;
  }
  const channelId = resolveNotificationChannel(data?.type);
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: data || {},
      },
      trigger: Platform.OS === 'android' ? { channelId } : null,
    });
  } catch {
    // ignore alert failure
  }
}

/**
 * Send push notification using Expo Push API directly.
 */
export async function sendPushNotification(
  expoPushToken: string,
  title: string,
  body: string,
  data?: Record<string, any>
): Promise<boolean> {
  if (!expoPushToken || !expoPushToken.includes('ExponentPushToken')) {
    return false;
  }

  const channelId = resolveNotificationChannel(data?.type);
  const message = {
    to: expoPushToken,
    sound: 'default',
    title,
    body,
    priority: 'high',
    channelId,
    mutableContent: true,
    data: data || {},
  };

  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });
    return res.ok;
  } catch (error) {
    console.warn(
      'Failed to dispatch push notification:',
      formatAppError(error)
    );
    return false;
  }
}

/**
 * Test push & local notification readiness right on this device.
 */
export async function sendSelfTestNotification(
  userId?: string
): Promise<{ ok: boolean; detail: string }> {
  if (isUnsupportedNotifEnv || !Notifications) {
    return {
      ok: false,
      detail:
        'Push notifications are supported on installed iOS and Android builds.',
    };
  }

  const token = await registerForPushNotificationsAsync(userId);
  await triggerLocalAlert(
    'Boundless',
    'Notifications are active on your device.',
    { type: 'ping' }
  );

  if (!token) {
    return {
      ok: false,
      detail:
        'Local alert fired, but push permission or FCM token is unavailable.',
    };
  }

  const pushed = await sendPushNotification(
    token,
    'Boundless',
    'Remote push notifications are connected.',
    { type: 'ping' }
  );

  return {
    ok: pushed,
    detail: pushed
      ? 'Test notification sent via push service.'
      : 'Local alert fired, but remote push could not be reached right now.',
  };
}

/**
 * Dispatch a push notification to paired partner via Edge Function (if deployed)
 * with clean client-side Expo Push fallback.
 */
export async function sendNotificationToPartner(
  partnerId: string,
  title: string,
  body: string,
  data?: Record<string, any>
): Promise<void> {
  if (!partnerId || partnerId === 'demo-partner-2') return;
  const channelId = resolveNotificationChannel(data?.type);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    const headers: Record<string, string> | undefined = accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : undefined;

    const fnRes = await supabase.functions.invoke('send-push', {
      body: { partnerId, title, body, data: data || {}, channelId },
      headers,
    });
    if (!fnRes.error && fnRes.data?.sent) {
      return;
    }
  } catch {
    // Edge Function optional; fall back to direct Expo Push dispatch
  }

  try {
    const { data: partner, error } = await supabase
      .from('users')
      .select('expo_push_token')
      .eq('id', partnerId)
      .maybeSingle();

    if (error && isMissingSchemaError(error)) {
      return;
    }

    if (partner?.expo_push_token) {
      await sendPushNotification(partner.expo_push_token, title, body, data);
    }
  } catch (e) {
    console.warn('Failed to notify partner:', formatAppError(e));
  }
}

function formatGameTitle(gameType?: string): string {
  switch (gameType) {
    case 'hearts_grid':
      return 'Hearts & Roses';
    case 'know_me_quiz':
      return 'How Well Do You Know Me';
    case 'this_or_that':
      return 'This or That';
    case 'truth_dare':
      return 'Truth or Tender Dare';
    default:
      return 'a couple game';
  }
}

/**
 * Subscribe to ALL real-time partner events: messages (text, photos, voice, whispers),
 * heartbeats, moments, letters, couple games, and daily rituals.
 */
export function subscribeToPartnerRealtimeAlerts(
  userId: string,
  partnerId: string,
  partnerName: string,
  onWidgetRelevantEvent?: (eventType: 'ping' | 'status') => void
): () => void {
  if (!userId || !partnerId) return () => {};
  const label = partnerName || 'Your partner';
  const coupleKey = [userId, partnerId].sort().join('_');

  const channel = supabase
    .channel(`partner-alerts:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (!shouldEmitRealtimeAlert(`msg:${row.id || Date.now()}`)) return;
        const parsed = parseMessagePayload(row.text);
        let title = `Message from ${label}`;
        let body = 'Open Chat to read.';
        if (row.image_url) {
          title = `Photo from ${label}`;
          body = 'Sent you a photo.';
        } else if (row.audio_url) {
          title = `Voice note from ${label}`;
          body = 'Sent a voice note.';
        } else if (parsed.isWhisper) {
          title = `Whisper from ${label}`;
          body = 'Hold softly in Chat to read.';
        }
        triggerLocalAlert(title, body, { type: 'message' });
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'pings',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (!shouldEmitRealtimeAlert(`ping:${row.id || Date.now()}`)) return;
        triggerLocalAlert('Heartbeat', `${label} is thinking of you.`, {
          type: 'ping',
        });
        onWidgetRelevantEvent?.('ping');
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'status_posts',
        filter: `user_id=eq.${partnerId}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (!shouldEmitRealtimeAlert(`status:${row.id || Date.now()}`)) return;
        triggerLocalAlert('New moment', `${label} shared a moment with you.`, {
          type: 'status',
          postId: row.id,
        });
        onWidgetRelevantEvent?.('status');
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'love_jar',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (!shouldEmitRealtimeAlert(`letter:${row.id || Date.now()}`)) return;
        triggerLocalAlert(
          'New letter',
          `${label} left a letter for you in Memories.`,
          { type: 'love_jar' }
        );
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'game_sessions',
        filter: `couple_key=eq.${coupleKey}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (row.created_by !== partnerId) return;
        if (!shouldEmitRealtimeAlert(`game-new:${row.id}`)) return;
        triggerLocalAlert(
          'Game invitation',
          `${label} started ${formatGameTitle(row.game_type)} with you.`,
          {
            type: 'game_invite',
            sessionId: row.id,
            gameType: row.game_type,
          }
        );
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'game_sessions',
        filter: `couple_key=eq.${coupleKey}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (row.current_turn_user_id !== userId) return;
        if (
          !shouldEmitRealtimeAlert(
            `game-turn:${row.id}:${row.round_number || 1}`
          )
        ) {
          return;
        }
        triggerLocalAlert(
          'Your turn',
          `${label} played in ${formatGameTitle(row.game_type)}.`,
          {
            type: 'game_turn',
            sessionId: row.id,
            gameType: row.game_type,
          }
        );
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'daily_checkins',
        filter: `user_id=eq.${partnerId}`,
      },
      (payload) => {
        const row: any = payload.new || {};
        if (!shouldEmitRealtimeAlert(`checkin:${row.id || Date.now()}`)) return;
        triggerLocalAlert(
          'Daily check-in',
          `${label} shared a ${row.ritual_type || 'daily'} check-in.`,
          {
            type: 'daily_checkin',
            dateKey: row.date_key,
          }
        );
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export const sendPushNotificationToPartner = sendNotificationToPartner;
