import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const isUnsupportedEnv =
  Platform.OS === 'web' || (Platform.OS === 'android' && isExpoGo);

let Notifications: any = null;
if (!isUnsupportedEnv) {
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
    console.warn('[Notifications] Could not load expo-notifications in utils:', e);
  }
}

export async function registerForLocalNotifications(): Promise<boolean> {
  if (isUnsupportedEnv || !Notifications) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'General',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#BD5568',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  return finalStatus === 'granted';
}

export async function getDevicePushToken(): Promise<string | null> {
  if (isUnsupportedEnv || !Notifications) return null;
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    return token.data;
  } catch {
    return null;
  }
}

export async function registerTokenWithBackend(
  _userId: string,
  _token: string
): Promise<void> {
  // Handled during push registration
}

export function getRouteForNotification(notification: any): string | null {
  const type = notification?.request?.content?.data?.type;
  if (type === 'chat' || type === 'message') return '/(tabs)/chat';
  if (type === 'love_jar') return '/(tabs)/memories';
  if (type === 'ping') return '/heartbeat';
  if (
    type === 'status' ||
    type === 'like' ||
    type === 'mood' ||
    type === 'daily_question'
  ) {
    return '/(tabs)/home';
  }
  return null;
}

export async function scheduleDailyQuestionReminder(): Promise<void> {
  if (!Notifications || isUnsupportedEnv) return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled || []) {
      if (item?.content?.data?.type === 'daily_question') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Today's prompt is ready",
        body: "Submit your answer to reveal your partner's response.",
        data: { type: 'daily_question' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.DAILY ?? 'daily',
        hour: 9,
        minute: 0,
      } as any,
    });
  } catch (e) {
    console.warn('Failed to schedule daily reminder:', e);
  }
}

export async function sendMissYouLocalNotification(
  partnerName: string
): Promise<void> {
  if (!Notifications || isUnsupportedEnv) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${partnerName} sent a heartbeat`,
        body: 'Thinking of you right now.',
        sound: 'default',
        data: { type: 'ping' },
      },
      trigger: null,
    });
  } catch (e) {
    console.warn('Failed to trigger local ping:', e);
  }
}

export async function scheduleReunionReminders(
  reunionDateStr?: string | null
): Promise<void> {
  if (!Notifications || isUnsupportedEnv) return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled || []) {
      if (item?.content?.data?.type === 'reunion_reminder') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
    if (!reunionDateStr) return;

    const target = new Date(reunionDateStr);
    if (Number.isNaN(target.getTime())) return;

    const checkpoints = [
      {
        daysBefore: 7,
        title: 'One week until your reunion',
        body: 'Seven days left until you are in the same place again.',
      },
      {
        daysBefore: 1,
        title: 'Tomorrow is the day',
        body: 'Only one sleep left until your reunion.',
      },
      {
        daysBefore: 0,
        title: 'Reunion day is here',
        body: 'Today is the day you finally meet again.',
      },
    ];

    const now = Date.now();
    for (const cp of checkpoints) {
      const fireAt = new Date(target.getTime() - cp.daysBefore * 86400000);
      fireAt.setHours(9, 0, 0, 0);
      if (fireAt.getTime() > now + 60_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: cp.title,
            body: cp.body,
            sound: 'default',
            data: { type: 'reunion_reminder' },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
            date: fireAt,
          } as any,
        });
      }
    }
  } catch (e) {
    console.warn('Failed to schedule reunion reminders:', e);
  }
}

export async function cancelAllBoundlessNotifications(): Promise<void> {
  if (!Notifications || isUnsupportedEnv) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignored
  }
}
