/**
 * Boundless 2.0 - Application Configuration & Constants
 */

// App Metadata
export const APP_NAME: string = 'Boundless';
export const APP_VERSION: string = '2.0.0';
export const APP_SLUG: string = 'boundless';

// Core Business Rules & Limits
export const MAX_CIRCLE_SIZE: number = 15; // Max 15 people in private circle
export const STREAK_RESET_TIME: string = '00:00'; // Midnight in user local timezone
export const STREAK_GRACE_PERIOD_HOURS: number = 4; // 4-hour grace period for streak maintenance
export const MAX_FILE_UPLOAD_SIZE: number = 50 * 1024 * 1024; // 50 MB in bytes
export const MAX_VOICE_NOTE_DURATION_SECONDS: number = 300; // 5 minutes

// Supported Media Types
export const SUPPORTED_MEDIA_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'audio/m4a',
  'audio/mp4',
  'audio/mpeg',
  'audio/aac',
] as const;

// Mini-Games List
export const GAME_TYPES = [
  { id: 'chess', title: 'Chess', description: 'Classic game of strategy and wits', minPlayers: 2, maxPlayers: 2 },
  { id: 'checkers', title: 'Checkers', description: 'Quick, casual tactical battle', minPlayers: 2, maxPlayers: 2 },
  { id: 'uno', title: 'Uno Cards', description: 'Fast-paced matching card fun', minPlayers: 2, maxPlayers: 2 },
  { id: 'truth_dare', title: 'Truth or Dare', description: 'Intimate questions & romantic challenges', minPlayers: 2, maxPlayers: 2 },
  { id: 'would_you_rather', title: 'Would You Rather', description: 'Discover unexpected thoughts about each other', minPlayers: 2, maxPlayers: 2 },
  { id: 'compatibility', title: 'Compatibility Quiz', description: 'Test how well you truly know your partner', minPlayers: 2, maxPlayers: 2 },
] as const;

export type GameTypeId = (typeof GAME_TYPES)[number]['id'];

// Mood Options
export const MOOD_OPTIONS = [
  { id: 'happy', label: 'Happy', icon: 'sun', color: '#65625D', description: 'Feeling upbeat and joyful' },
  { id: 'loved', label: 'Loved', icon: 'heart', color: '#B54857', description: 'Wrapped in your affection' },
  { id: 'tired', label: 'Tired', icon: 'moon', color: '#65625D', description: 'Needs quiet rest' },
  { id: 'sad', label: 'Low', icon: 'cloud', color: '#65625D', description: 'Needs extra reassurance' },
  { id: 'excited', label: 'Excited', icon: 'sun', color: '#18181B', description: 'Looking forward to something' },
  { id: 'anxious', label: 'Overwhelmed', icon: 'cloud', color: '#65625D', description: 'Needs comfort and calm' },
  { id: 'grateful', label: 'Grateful', icon: 'heart', color: '#2E7D55', description: 'Grounded and appreciative' },
  { id: 'needy', label: 'Missing You', icon: 'heart', color: '#B54857', description: 'Thinking of you right now' },
] as const;

export type MoodId = (typeof MOOD_OPTIONS)[number]['id'];

// Appwrite Backend Configuration & Collection IDs
export const APPWRITE_ENDPOINT: string =
  process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT || 'https://fra.cloud.appwrite.io/v1';

export const APPWRITE_PROJECT_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID || '6aa88b3a000ef6f227a3';

export const APPWRITE_PLATFORM: string =
  process.env.EXPO_PUBLIC_APPWRITE_PLATFORM || 'com.boundless.app';

export const DATABASE_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'boundless-db';

export const STORAGE_BUCKET_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_STORAGE_BUCKET_ID || 'boundless-media';

// All 18 Appwrite Collections (Configurable via ENV or Default Fallbacks)
export const USERS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_USERS_COLLECTION_ID || 'users';

export const COUPLES_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_COUPLES_COLLECTION_ID || 'couples';

export const MESSAGES_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_MESSAGES_COLLECTION_ID || 'messages';

export const MOMENTS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_MOMENTS_COLLECTION_ID || 'moments';

export const LOVE_JAR_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_LOVE_JAR_COLLECTION_ID || 'love_jar';

export const TIME_CAPSULES_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_TIME_CAPSULES_COLLECTION_ID || 'time_capsules';

export const BUCKET_LIST_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_BUCKET_LIST_COLLECTION_ID || 'bucket_list';

export const DECISIONS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_DECISIONS_COLLECTION_ID || 'decisions';

export const GRATITUDE_WALL_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_GRATITUDE_WALL_COLLECTION_ID || 'gratitude_wall';

export const GOALS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_GOALS_COLLECTION_ID || 'goals';

export const DREAM_JOURNAL_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_DREAM_JOURNAL_COLLECTION_ID || 'dream_journal';

export const CONSTITUTION_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_CONSTITUTION_COLLECTION_ID || 'constitution';

export const COUNTDOWNS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_COUNTDOWNS_COLLECTION_ID || 'countdowns';

export const HEARTBEATS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_HEARTBEATS_COLLECTION_ID || 'heartbeats';

export const MISS_YOU_PINGS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_MISS_YOU_PINGS_COLLECTION_ID || 'miss_you_pings';

export const GAME_SESSIONS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_GAME_SESSIONS_COLLECTION_ID || 'game_sessions';

export const YEARBOOK_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_YEARBOOK_COLLECTION_ID || 'yearbook';

export const NOTIFICATIONS_COLLECTION_ID: string =
  process.env.EXPO_PUBLIC_NOTIFICATIONS_COLLECTION_ID || 'notifications';

// Global Config Object
export const CONFIG = {
  appName: APP_NAME,
  version: APP_VERSION,
  slug: APP_SLUG,
  maxCircleSize: MAX_CIRCLE_SIZE,
  streakResetTime: STREAK_RESET_TIME,
  maxFileUploadSize: MAX_FILE_UPLOAD_SIZE,
  supportedMediaTypes: SUPPORTED_MEDIA_TYPES,
  gameTypes: GAME_TYPES,
  moods: MOOD_OPTIONS,
  appwrite: {
    endpoint: APPWRITE_ENDPOINT,
    projectId: APPWRITE_PROJECT_ID,
    platform: APPWRITE_PLATFORM,
    databaseId: DATABASE_ID,
    storageBucketId: STORAGE_BUCKET_ID,
    collections: {
      users: USERS_COLLECTION_ID,
      couples: COUPLES_COLLECTION_ID,
      messages: MESSAGES_COLLECTION_ID,
      moments: MOMENTS_COLLECTION_ID,
      loveJar: LOVE_JAR_COLLECTION_ID,
      timeCapsules: TIME_CAPSULES_COLLECTION_ID,
      bucketList: BUCKET_LIST_COLLECTION_ID,
      decisions: DECISIONS_COLLECTION_ID,
      gratitudeWall: GRATITUDE_WALL_COLLECTION_ID,
      goals: GOALS_COLLECTION_ID,
      dreamJournal: DREAM_JOURNAL_COLLECTION_ID,
      constitution: CONSTITUTION_COLLECTION_ID,
      countdowns: COUNTDOWNS_COLLECTION_ID,
      heartbeats: HEARTBEATS_COLLECTION_ID,
      missYouPings: MISS_YOU_PINGS_COLLECTION_ID,
      gameSessions: GAME_SESSIONS_COLLECTION_ID,
      yearbook: YEARBOOK_COLLECTION_ID,
      notifications: NOTIFICATIONS_COLLECTION_ID,
    },
  },
} as const;

export const APPWRITE_CONFIG = CONFIG.appwrite;
export type AppConfig = typeof CONFIG;
export default CONFIG;
