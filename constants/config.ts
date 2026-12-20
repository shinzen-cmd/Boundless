/**
 * Boundless — Application Configuration & Constants
 */

// App Metadata
export const APP_NAME: string = 'Boundless';
export const APP_VERSION: string = '1.6.0';
export const APP_SLUG: string = 'boundless';

// Core Business Rules & Limits
export const MAX_CIRCLE_SIZE: number = 2; // Strictly private space for two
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

// Couple Games & Conversation Decks
export const GAME_TYPES = [
  {
    id: 'hearts_grid',
    title: 'Hearts & Roses',
    description: 'Turn-based 3x3 strategy board for two',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'know_me_quiz',
    title: 'Know Me Quiz',
    description: 'Answer and predict how your partner sees you',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'this_or_that',
    title: 'This or That',
    description: 'Rapid romantic preferences & alignment score',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'truth_dare',
    title: 'Truth or Tender Dare',
    description: 'Honest reflections & thoughtful long-distance dares',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'would_you_rather',
    title: 'Would You Rather',
    description: '20 curated prompts to spark playful conversation',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'deep_questions',
    title: 'Deep Questions',
    description: '20 intimate prompts for unhurried nights',
    minPlayers: 2,
    maxPlayers: 2,
  },
] as const;

export type GameTypeId = (typeof GAME_TYPES)[number]['id'];

// Mood Options
export const MOOD_OPTIONS = [
  { id: 'happy', label: 'Happy', icon: 'sun', color: '#755E64', description: 'Feeling upbeat and joyful' },
  { id: 'loved', label: 'Loved', icon: 'heart', color: '#BD5568', description: 'Wrapped in your affection' },
  { id: 'tired', label: 'Tired', icon: 'moon', color: '#755E64', description: 'Needs quiet rest' },
  { id: 'sad', label: 'Low', icon: 'cloud', color: '#755E64', description: 'Needs extra reassurance' },
  { id: 'excited', label: 'Excited', icon: 'sun', color: '#2A1C20', description: 'Looking forward to something' },
  { id: 'anxious', label: 'Overwhelmed', icon: 'cloud', color: '#755E64', description: 'Needs comfort and calm' },
  { id: 'grateful', label: 'Grateful', icon: 'heart', color: '#3B8462', description: 'Grounded and appreciative' },
  { id: 'needy', label: 'Missing You', icon: 'heart', color: '#BD5568', description: 'Thinking of you right now' },
] as const;

export type MoodId = (typeof MOOD_OPTIONS)[number]['id'];

/**
 * @deprecated Legacy Appwrite identifiers retained only for backwards compatibility.
 * Boundless runs on Supabase (`lib/supabase/client.ts`).
 */
export const APPWRITE_ENDPOINT: string =
  process.env.EXPO_PUBLIC_APPWRITE_ENDPOINT || '';
/** @deprecated Legacy Appwrite identifier. */
export const APPWRITE_PROJECT_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID || '';
/** @deprecated Legacy Appwrite identifier. */
export const APPWRITE_PLATFORM: string =
  process.env.EXPO_PUBLIC_APPWRITE_PLATFORM || 'com.boundless.app';
/** @deprecated Legacy Appwrite identifier. */
export const DATABASE_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'boundless-db';
/** @deprecated Legacy Appwrite identifier. */
export const STORAGE_BUCKET_ID: string =
  process.env.EXPO_PUBLIC_APPWRITE_STORAGE_BUCKET_ID || 'boundless-media';

/** @deprecated Legacy Appwrite collection key. */
export const USERS_COLLECTION_ID: string = 'users';
/** @deprecated Legacy Appwrite collection key. */
export const COUPLES_COLLECTION_ID: string = 'couples';
/** @deprecated Legacy Appwrite collection key. */
export const MESSAGES_COLLECTION_ID: string = 'messages';
/** @deprecated Legacy Appwrite collection key. */
export const MOMENTS_COLLECTION_ID: string = 'moments';
/** @deprecated Legacy Appwrite collection key. */
export const LOVE_JAR_COLLECTION_ID: string = 'love_jar';
/** @deprecated Legacy Appwrite collection key. */
export const TIME_CAPSULES_COLLECTION_ID: string = 'time_capsules';
/** @deprecated Legacy Appwrite collection key. */
export const BUCKET_LIST_COLLECTION_ID: string = 'bucket_list';
/** @deprecated Legacy Appwrite collection key. */
export const DECISIONS_COLLECTION_ID: string = 'decisions';
/** @deprecated Legacy Appwrite collection key. */
export const GRATITUDE_WALL_COLLECTION_ID: string = 'gratitude_wall';
/** @deprecated Legacy Appwrite collection key. */
export const GOALS_COLLECTION_ID: string = 'goals';
/** @deprecated Legacy Appwrite collection key. */
export const DREAM_JOURNAL_COLLECTION_ID: string = 'dream_journal';
/** @deprecated Legacy Appwrite collection key. */
export const CONSTITUTION_COLLECTION_ID: string = 'constitution';
/** @deprecated Legacy Appwrite collection key. */
export const COUNTDOWNS_COLLECTION_ID: string = 'countdowns';
/** @deprecated Legacy Appwrite collection key. */
export const HEARTBEATS_COLLECTION_ID: string = 'heartbeats';
/** @deprecated Legacy Appwrite collection key. */
export const MISS_YOU_PINGS_COLLECTION_ID: string = 'miss_you_pings';
/** @deprecated Legacy Appwrite collection key. */
export const GAME_SESSIONS_COLLECTION_ID: string = 'game_sessions';
/** @deprecated Legacy Appwrite collection key. */
export const YEARBOOK_COLLECTION_ID: string = 'yearbook';
/** @deprecated Legacy Appwrite collection key. */
export const NOTIFICATIONS_COLLECTION_ID: string = 'notifications';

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
  /** @deprecated Legacy Appwrite configuration kept only for reference. */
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

/** @deprecated Legacy Appwrite configuration alias. */
export const APPWRITE_CONFIG = CONFIG.appwrite;
export type AppConfig = typeof CONFIG;
export default CONFIG;
