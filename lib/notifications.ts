import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { supabase } from './supabase/client';

const FALLBACK_EAS_PROJECT_ID = '64db1c43-7bdc-45cf-88b9-217fae12db0d';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const isUnsupportedNotifEnv =
  Platform.OS === 'web' || (Platform.OS === 'android' && isExpoGo);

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
    console.warn('[Notifications] Could not load expo-notifications:', e);
  }
}

export function resolveNotificationChannel(type?: string): string {
  switch (type) {
    case 'ping':
      return 'heartbeat';
    case 'status':
    case 'like':
      return 'moments';
    case 'message':
    case 'chat':
      return 'messages';
    case 'love_jar':
      return 'letters';
    default:
      return 'default';
  }
}

async function setupAndroidNotificationChannels() {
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
      name: 'Letters',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 220],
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
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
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
    const pushTokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    token = pushTokenData.data;

    if (userId && userId !== 'demo-user-1' && token) {
      await supabase
        .from('users')
        .update({ expo_push_token: token })
        .eq('id', userId);
    }
  } catch (error) {
    console.warn('Error obtaining push token:', error);
  }

  return token;
}

/**
 * Trigger an immediate local alert on mobile using the appropriate floral-rose channel.
 */
export async function triggerLocalAlert(
  title: string,
  body: string,
  data?: Record<string, any>
): Promise<void> {
  if (isUnsupportedNotifEnv || !Notifications?.scheduleNotificationAsync) {
    return;
  }
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: data || {},
      },
      trigger: null,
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
    console.warn('Failed to dispatch push notification:', error);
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
      detail: 'Push notifications are supported on installed iOS and Android builds.',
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
      detail: 'Local alert fired, but push permission or FCM token is unavailable.',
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
  if (!partnerId) return;
  const channelId = resolveNotificationChannel(data?.type);

  try {
    const fnRes = await supabase.functions.invoke('send-push', {
      body: { partnerId, title, body, data: data || {}, channelId },
    });
    if (!fnRes.error && fnRes.data?.sent) {
      return;
    }
  } catch {
    // Edge Function optional; fall back to direct Expo Push dispatch
  }

  try {
    const { data: partner } = await supabase
      .from('users')
      .select('expo_push_token')
      .eq('id', partnerId)
      .maybeSingle();

    if (partner?.expo_push_token) {
      await sendPushNotification(partner.expo_push_token, title, body, data);
    }
  } catch (e) {
    console.warn('Failed to notify partner:', e);
  }
}

/**
 * Subscribe to live partner pings, shared moments, and sealed letters so mobile
 * users get immediate alerts and widgets refresh even while inside the app.
 */
export function subscribeToPartnerRealtimeAlerts(
  userId: string,
  partnerId: string,
  partnerName: string,
  onWidgetRelevantEvent?: (eventType: 'ping' | 'status') => void
): () => void {
  if (!userId || !partnerId) return () => {};
  const label = partnerName || 'Your partner';

  const channel = supabase
    .channel(`partner-alerts:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'pings',
        filter: `receiver_id=eq.${userId}`,
      },
      () => {
        triggerLocalAlert('Heartbeat', `${label} sent you a pulse.`, {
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
      () => {
        triggerLocalAlert('New moment', `${label} shared a new moment.`, {
          type: 'status',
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
      () => {
        triggerLocalAlert(
          'New letter',
          `${label} left a letter for you in Memories.`,
          { type: 'love_jar' }
        );
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export const sendPushNotificationToPartner = sendNotificationToPartner;
