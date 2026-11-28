import { AppwriteDocument } from './appwrite';

export enum NotificationType {
  MISS_YOU = 'miss_you',
  HEARTBEAT = 'heartbeat',
  MESSAGE = 'message',
  STREAK = 'streak',
  TIME_CAPSULE = 'time_capsule',
  GAME_INVITE = 'game_invite',
  SNAP = 'snap',
  MOOD = 'mood',
  CALL = 'call',
  COUNTDOWN = 'countdown',
  GRATITUDE = 'gratitude',
  DREAM = 'dream',
  AMBIENT = 'ambient',
}

export interface AppNotification {
  notificationId: string;
  userId: string;
  type:
  | NotificationType
  | 'miss_you'
  | 'heartbeat'
  | 'message'
  | 'streak'
  | 'time_capsule'
  | 'game_invite'
  | string;
  title?: string;
  body?: string;
  data?: Record<string, any> | null;
  isRead: boolean;
  createdAt: string;
}

export type AppNotificationDocument = AppNotification & AppwriteDocument;

export interface CreateNotificationDTO {
  userId: string;
  type: NotificationType | string;
  title?: string;
  body: string;
  data?: Record<string, any>;
}
