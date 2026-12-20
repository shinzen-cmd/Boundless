import { create } from 'zustand';
import {
  DEMO_ALBUM_PHOTOS,
  DEMO_BUCKET_LIST,
  DEMO_COUNTDOWNS,
  DEMO_COUPLE_STREAK,
  DEMO_DAILY_CHECKINS,
  DEMO_GAME_SESSIONS,
  DEMO_LOVE_JAR_NOTES,
  DEMO_MESSAGES,
  DEMO_MOMENTS,
  DEMO_PARTNER_ANSWER,
  DEMO_USER,
} from '../utils/demoUser';
import {
  CoupleCountdownRecord,
  CoupleStreakRecord,
  DailyCheckinRecord,
  RitualType,
  computeStreakUpdate,
  getLocalDateKey,
} from '../lib/engagement/streaks';
import {
  GameSessionRecord,
  InteractiveGameType,
  createInitialGameSession,
  simulatePartnerGameAction,
} from '../lib/games/engine';

export interface DemoMoment {
  id: string;
  user_id?: string;
  text: string;
  image_url?: string | null;
  liked_by?: string[];
  created_at: string;
}

export interface DemoPing {
  id: string;
  sender_id: string;
  receiver_id: string;
  created_at: string;
}

export interface DemoAnswer {
  user_id: string;
  answer_text: string;
}

export interface DemoBucketItem {
  id: string;
  title: string;
  category: string;
  completed: boolean;
  completed_at?: string | null;
  created_at: string;
}

export interface DemoAlbumPhoto {
  id: string;
  user_id?: string;
  image_url: string;
  caption?: string | null;
  location?: string | null;
  collection: string;
  taken_at: string;
  is_favorite: boolean;
  in_yearbook: boolean;
  created_at: string;
}

interface DemoStoreState {
  messages: any[];
  notes: any[];
  moments: DemoMoment[];
  pings: DemoPing[];
  bucketList: DemoBucketItem[];
  albumPhotos: DemoAlbumPhoto[];
  myAnswer: DemoAnswer | null;
  partnerAnswer: DemoAnswer | null;
  gameSessions: GameSessionRecord[];
  dailyCheckins: DailyCheckinRecord[];
  coupleStreak: CoupleStreakRecord;
  countdowns: CoupleCountdownRecord[];
  likedPostIds: string[];
  needToday: string | null;
  loveLanguage: string | null;
  partnerNeedToday: string | null;
  partnerLoveLanguage: string | null;
  addMessage: (msg: any) => void;
  updateMessageReactions: (messageId: string, reactions: any[]) => void;
  addNote: (note: any) => void;
  openNote: (noteId: string) => void;
  togglePinNote: (noteId: string) => void;
  deleteNote: (noteId: string) => void;
  addMoment: (moment: DemoMoment) => void;
  togglePostLike: (postId: string, userId?: string) => void;
  addPing: (ping: DemoPing) => void;
  setMyAnswer: (answer: DemoAnswer | null) => void;
  addBucketItem: (item: DemoBucketItem) => void;
  toggleBucketItem: (id: string) => void;
  deleteBucketItem: (id: string) => void;
  addAlbumPhoto: (photo: DemoAlbumPhoto) => void;
  toggleAlbumFavorite: (id: string) => void;
  toggleAlbumYearbook: (id: string) => void;
  deleteAlbumPhoto: (id: string) => void;
  createGameSession: (gameType: InteractiveGameType) => GameSessionRecord;
  upsertGameSession: (session: GameSessionRecord) => void;
  simulatePartnerGameTurn: (sessionId: string) => GameSessionRecord | null;
  recordDailyCheckin: (params: {
    ritualType: RitualType;
    mood?: string | null;
    needToday?: string | null;
    note?: string | null;
  }) => DailyCheckinRecord;
  addCountdown: (params: {
    title: string;
    targetDate: string;
    category?: string;
  }) => CoupleCountdownRecord;
  deleteCountdown: (id: string) => void;
  setNeedToday: (need: string | null) => void;
  setLoveLanguage: (language: string | null) => void;
}

export const useDemoStore = create<DemoStoreState>((set, get) => ({
  messages: DEMO_MESSAGES,
  notes: DEMO_LOVE_JAR_NOTES,
  moments: DEMO_MOMENTS,
  pings: [
    {
      id: 'demo-ping-1',
      sender_id: 'demo-partner-2',
      receiver_id: 'demo-user-1',
      created_at: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    },
  ],
  bucketList: DEMO_BUCKET_LIST,
  albumPhotos: DEMO_ALBUM_PHOTOS,
  myAnswer: null,
  partnerAnswer: DEMO_PARTNER_ANSWER,
  gameSessions: DEMO_GAME_SESSIONS,
  dailyCheckins: DEMO_DAILY_CHECKINS,
  coupleStreak: DEMO_COUPLE_STREAK,
  countdowns: DEMO_COUNTDOWNS,
  likedPostIds: ['demo-moment-1'],
  needToday: DEMO_USER.need_today,
  loveLanguage: DEMO_USER.love_language,
  partnerNeedToday: DEMO_USER.partner_need_today,
  partnerLoveLanguage: DEMO_USER.partner_love_language,

  addMessage: (msg) =>
    set((state) => ({ messages: [...state.messages, msg] })),
  updateMessageReactions: (messageId, reactions) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId ? { ...m, reactions } : m
      ),
    })),
  addNote: (note) => set((state) => ({ notes: [note, ...state.notes] })),
  openNote: (noteId) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === noteId ? { ...n, opened_at: new Date().toISOString() } : n
      ),
    })),
  togglePinNote: (noteId) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === noteId ? { ...n, is_pinned: !n.is_pinned } : n
      ),
    })),
  deleteNote: (noteId) =>
    set((state) => ({
      notes: state.notes.filter((n) => n.id !== noteId),
    })),
  addMoment: (moment) =>
    set((state) => ({ moments: [moment, ...state.moments] })),
  togglePostLike: (postId, userId = DEMO_USER.id) =>
    set((state) => {
      const alreadyLiked = state.likedPostIds.includes(postId);
      const nextLikedIds = alreadyLiked
        ? state.likedPostIds.filter((id) => id !== postId)
        : [...state.likedPostIds, postId];
      const nextMoments = state.moments.map((m) => {
        if (m.id !== postId) return m;
        const current = Array.isArray(m.liked_by) ? m.liked_by : [];
        const liked_by = alreadyLiked
          ? current.filter((uid) => uid !== userId)
          : Array.from(new Set([...current, userId]));
        return { ...m, liked_by };
      });
      return { likedPostIds: nextLikedIds, moments: nextMoments };
    }),
  addPing: (ping) => set((state) => ({ pings: [ping, ...state.pings] })),
  setMyAnswer: (answer) => set({ myAnswer: answer }),
  addBucketItem: (item) =>
    set((state) => ({ bucketList: [item, ...state.bucketList] })),
  toggleBucketItem: (id) =>
    set((state) => ({
      bucketList: state.bucketList.map((item) =>
        item.id === id
          ? {
              ...item,
              completed: !item.completed,
              completed_at: !item.completed ? new Date().toISOString() : null,
            }
          : item
      ),
    })),
  deleteBucketItem: (id) =>
    set((state) => ({
      bucketList: state.bucketList.filter((item) => item.id !== id),
    })),
  addAlbumPhoto: (photo) =>
    set((state) => ({ albumPhotos: [photo, ...state.albumPhotos] })),
  toggleAlbumFavorite: (id) =>
    set((state) => ({
      albumPhotos: state.albumPhotos.map((p) =>
        p.id === id ? { ...p, is_favorite: !p.is_favorite } : p
      ),
    })),
  toggleAlbumYearbook: (id) =>
    set((state) => ({
      albumPhotos: state.albumPhotos.map((p) =>
        p.id === id ? { ...p, in_yearbook: !p.in_yearbook } : p
      ),
    })),
  deleteAlbumPhoto: (id) =>
    set((state) => ({
      albumPhotos: state.albumPhotos.filter((p) => p.id !== id),
    })),

  createGameSession: (gameType) => {
    const created = createInitialGameSession({
      createdBy: DEMO_USER.id,
      partnerId: DEMO_USER.partner_id,
      gameType,
    });
    set((state) => ({
      gameSessions: [created, ...state.gameSessions],
    }));
    return created;
  },

  upsertGameSession: (session) =>
    set((state) => {
      const exists = state.gameSessions.some((s) => s.id === session.id);
      return {
        gameSessions: exists
          ? state.gameSessions.map((s) => (s.id === session.id ? session : s))
          : [session, ...state.gameSessions],
      };
    }),

  simulatePartnerGameTurn: (sessionId) => {
    const existing = get().gameSessions.find((s) => s.id === sessionId);
    if (!existing) return null;
    const updated = simulatePartnerGameAction(existing, DEMO_USER.partner_id);
    set((state) => ({
      gameSessions: state.gameSessions.map((s) =>
        s.id === sessionId ? updated : s
      ),
    }));
    return updated;
  },

  recordDailyCheckin: ({ ritualType, mood, needToday, note }) => {
    const dateKey = getLocalDateKey();
    const record: DailyCheckinRecord = {
      id: `demo-checkin-${dateKey}-${ritualType}`,
      user_id: DEMO_USER.id,
      partner_id: DEMO_USER.partner_id,
      date_key: dateKey,
      ritual_type: ritualType,
      mood: mood ?? null,
      need_today: needToday ?? get().needToday ?? null,
      note: note ?? null,
      created_at: new Date().toISOString(),
    };
    set((state) => {
      const filtered = state.dailyCheckins.filter(
        (c) =>
          !(
            c.user_id === DEMO_USER.id &&
            c.date_key === dateKey &&
            c.ritual_type === ritualType
          )
      );
      const nextStreak = computeStreakUpdate(state.coupleStreak, dateKey);
      return {
        dailyCheckins: [record, ...filtered],
        coupleStreak: nextStreak,
      };
    });
    return record;
  },

  addCountdown: ({ title, targetDate, category }) => {
    const item: CoupleCountdownRecord = {
      id: `demo-countdown-${Date.now()}`,
      user_id: DEMO_USER.id,
      partner_id: DEMO_USER.partner_id,
      title: title.trim(),
      target_date: targetDate,
      category: category || 'Reunion',
      created_at: new Date().toISOString(),
    };
    set((state) => ({
      countdowns: [...state.countdowns, item].sort(
        (a, b) =>
          new Date(a.target_date).getTime() - new Date(b.target_date).getTime()
      ),
    }));
    return item;
  },

  deleteCountdown: (id) =>
    set((state) => ({
      countdowns: state.countdowns.filter((c) => c.id !== id),
    })),

  setNeedToday: (need) => set({ needToday: need }),
  setLoveLanguage: (language) => set({ loveLanguage: language }),
}));
