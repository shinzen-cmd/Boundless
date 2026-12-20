import {
  CoupleCountdownRecord,
  CoupleStreakRecord,
  DailyCheckinRecord,
  getLocalDateKey,
} from '../lib/engagement/streaks';
import {
  GameSessionRecord,
  createInitialGameSession,
  submitThisOrThatAnswers,
} from '../lib/games/engine';

export const DEMO_USER_VERSION = 4;

export function stripEmojis(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/[\u2600-\u27BF\uFE00-\uFE0F\u200D]/g, '')
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const DEMO_USER = {
  id: 'demo-user-1',
  version: DEMO_USER_VERSION,
  name: 'Tayyab',
  email: 'tayyab@boundless.app',
  pairing_code: 'LOVE24',
  partner_id: 'demo-partner-2',
  partner_name: 'Aisha',
  partner_home_city: 'London',
  partner_timezone: 'Europe/London',
  partner_mood: 'Missing you',
  partner_need_today: 'Quality time',
  partner_love_language: 'Words of Affirmation',
  mood: 'Relaxed',
  need_today: 'Reassurance',
  love_language: 'Quality Time',
  home_city: 'Lahore',
  reunion_date: new Date(Date.now() + 14 * 86400000).toISOString(),
  anniversary_date: new Date(Date.now() - 412 * 86400000).toISOString(),
  last_seen_together_at: new Date(Date.now() - 21 * 86400000).toISOString(),
};

export const DEMO_PARTNER_ANSWER = {
  user_id: 'demo-partner-2',
  answer_text:
    'Sitting across from each other at a quiet corner table with nowhere else to be.',
};

export const DEMO_LOVE_JAR_NOTES = [
  {
    id: 'demo-note-1',
    sender_id: 'demo-partner-2',
    receiver_id: 'demo-user-1',
    category: 'When you miss me',
    is_sealed: true,
    opened_at: null,
    unlock_at: null,
    is_pinned: false,
    content:
      'Think of the last quiet evening we walked without checking our phones. Fourteen days will pass faster than it feels tonight.',
    created_at: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
  },
  {
    id: 'demo-note-3',
    sender_id: 'demo-partner-2',
    receiver_id: 'demo-user-1',
    category: 'A promise',
    is_sealed: true,
    opened_at: null,
    unlock_at: new Date(Date.now() + 14 * 86400000).toISOString(),
    is_pinned: false,
    content:
      'Open this when we are finally in the same room again. Every quiet day apart only proved how steady this is.',
    created_at: new Date(Date.now() - 3600 * 1000 * 12).toISOString(),
  },
  {
    id: 'demo-note-2',
    sender_id: 'demo-partner-2',
    receiver_id: 'demo-user-1',
    category: 'Anytime',
    is_sealed: false,
    opened_at: new Date(Date.now() - 3600 * 1000 * 24).toISOString(),
    unlock_at: null,
    is_pinned: true,
    content:
      'No matter how busy the week gets, you are still the first person I want to tell everything to at the end of the day.',
    created_at: new Date(Date.now() - 3600 * 1000 * 26).toISOString(),
  },
];

export const DEMO_MESSAGES = [
  {
    id: 'demo-msg-1',
    sender_id: 'demo-partner-2',
    receiver_id: 'demo-user-1',
    text: 'Just got back from work and made tea. Wish you were sitting at the table.',
    reactions: [{ emoji: 'heart', userId: 'demo-user-1' }],
    is_read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: 'demo-msg-2',
    sender_id: 'demo-user-1',
    receiver_id: 'demo-partner-2',
    text: 'Two weeks from today. Already clearing my schedule for the entire weekend.',
    reactions: [{ emoji: 'thumbs_up', userId: 'demo-partner-2' }],
    is_read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
  },
  {
    id: 'demo-msg-3',
    sender_id: 'demo-partner-2',
    receiver_id: 'demo-user-1',
    text: 'whisper:v1:Counting down the hours until I do not have to say goodnight over a screen.',
    reactions: [],
    is_read: true,
    created_at: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
  },
];

export const DEMO_BUCKET_LIST = [
  {
    id: 'demo-bucket-1',
    title: 'Cook dinner together with both phones in another room',
    category: 'When we reunite',
    completed: false,
    completed_at: null,
    created_at: new Date(Date.now() - 86400000 * 18).toISOString(),
  },
  {
    id: 'demo-bucket-2',
    title: 'Walk along the South Bank at dusk with warm coffee',
    category: 'Places to visit',
    completed: false,
    completed_at: null,
    created_at: new Date(Date.now() - 86400000 * 12).toISOString(),
  },
  {
    id: 'demo-bucket-3',
    title: 'Finish Past Lives together on a quiet Sunday night',
    category: 'Watch together',
    completed: true,
    completed_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    created_at: new Date(Date.now() - 86400000 * 24).toISOString(),
  },
  {
    id: 'demo-bucket-4',
    title: 'Watch the sunrise from the same window before the city wakes',
    category: 'Everyday',
    completed: false,
    completed_at: null,
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
];

export const DEMO_ALBUM_PHOTOS = [
  {
    id: 'demo-album-1',
    user_id: 'demo-user-1',
    image_url:
      'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=900&q=80',
    caption: 'Quiet morning tea by the window before heading to the station.',
    location: 'London',
    collection: 'Together',
    taken_at: new Date(Date.now() - 86400000 * 22).toISOString(),
    is_favorite: true,
    in_yearbook: true,
    created_at: new Date(Date.now() - 86400000 * 22).toISOString(),
  },
  {
    id: 'demo-album-2',
    user_id: 'demo-partner-2',
    image_url:
      'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=900&q=80',
    caption: 'Late afternoon walk when we had nowhere we needed to rush.',
    location: 'Hampstead Heath',
    collection: 'Trips',
    taken_at: new Date(Date.now() - 86400000 * 35).toISOString(),
    is_favorite: true,
    in_yearbook: true,
    created_at: new Date(Date.now() - 86400000 * 35).toISOString(),
  },
  {
    id: 'demo-album-3',
    user_id: 'demo-user-1',
    image_url:
      'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=900&q=80',
    caption: 'Saved the ticket stub and pressed a rose stem into our book.',
    location: 'Lahore',
    collection: 'Everyday',
    taken_at: new Date(Date.now() - 86400000 * 9).toISOString(),
    is_favorite: false,
    in_yearbook: true,
    created_at: new Date(Date.now() - 86400000 * 9).toISOString(),
  },
  {
    id: 'demo-album-4',
    user_id: 'demo-partner-2',
    image_url:
      'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=900&q=80',
    caption: 'Evening rain over the lights while we stayed on voice call.',
    location: 'Covent Garden',
    collection: 'Together',
    taken_at: new Date(Date.now() - 86400000 * 4).toISOString(),
    is_favorite: false,
    in_yearbook: false,
    created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
];

export const DEMO_MOMENTS = [
  {
    id: 'demo-moment-1',
    user_id: 'demo-partner-2',
    text: 'Made warm cardamom tea and saved your favorite corner seat by the window.',
    image_url:
      'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=900&q=80',
    liked_by: ['demo-user-1'],
    created_at: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
  },
];

const DEMO_TODAY_KEY = getLocalDateKey();

export const DEMO_COUPLE_STREAK: CoupleStreakRecord = {
  couple_key: 'demo-partner-2_demo-user-1',
  user_one_id: 'demo-user-1',
  user_two_id: 'demo-partner-2',
  current_streak: 6,
  longest_streak: 14,
  last_completed_date: getLocalDateKey(new Date(Date.now() - 86400000)),
  grace_expires_at: new Date(Date.now() + 18 * 3600000).toISOString(),
  total_checkins: 28,
  updated_at: new Date(Date.now() - 3600000 * 5).toISOString(),
};

export const DEMO_DAILY_CHECKINS: DailyCheckinRecord[] = [
  {
    id: 'demo-checkin-partner-today',
    user_id: 'demo-partner-2',
    partner_id: 'demo-user-1',
    date_key: DEMO_TODAY_KEY,
    ritual_type: 'morning',
    mood: 'Missing you',
    need_today: 'Quality time',
    note: 'Thinking of you on the morning walk into work.',
    created_at: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
];

export const DEMO_COUNTDOWNS: CoupleCountdownRecord[] = [
  {
    id: 'demo-countdown-1',
    user_id: 'demo-user-1',
    partner_id: 'demo-partner-2',
    title: 'London Reunion Weekend',
    target_date: new Date(Date.now() + 14 * 86400000).toISOString(),
    category: 'Reunion',
    created_at: new Date(Date.now() - 86400000 * 10).toISOString(),
  },
  {
    id: 'demo-countdown-2',
    user_id: 'demo-partner-2',
    partner_id: 'demo-user-1',
    title: 'Second Anniversary',
    target_date: new Date(Date.now() + 62 * 86400000).toISOString(),
    category: 'Anniversary',
    created_at: new Date(Date.now() - 86400000 * 20).toISOString(),
  },
];

const demoThisOrThat = createInitialGameSession({
  id: 'demo-game-tot-1',
  createdBy: 'demo-partner-2',
  partnerId: 'demo-user-1',
  gameType: 'this_or_that',
  seed: 42,
});
if (demoThisOrThat.state.kind === 'this_or_that') {
  const preChoices: Record<string, 'A' | 'B'> = {};
  demoThisOrThat.state.cardIds.forEach((cid, i) => {
    preChoices[cid] = i % 2 === 0 ? 'A' : 'B';
  });
  demoThisOrThat.state = submitThisOrThatAnswers(
    demoThisOrThat.state,
    'demo-partner-2',
    preChoices
  );
}

export const DEMO_GAME_SESSIONS: GameSessionRecord[] = [
  createInitialGameSession({
    id: 'demo-game-grid-1',
    createdBy: 'demo-user-1',
    partnerId: 'demo-partner-2',
    gameType: 'hearts_grid',
    seed: 10,
  }),
  demoThisOrThat,
];
