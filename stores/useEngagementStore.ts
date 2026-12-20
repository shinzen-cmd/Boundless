import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  CoupleCountdownRecord,
  CoupleStreakRecord,
  DailyCheckinRecord,
  RitualType,
  getLocalDateKey,
} from '../lib/engagement/streaks';
import { formatAppError } from '../lib/errors';
import {
  AppUser,
  apiAddCountdown,
  apiDeleteCountdown,
  apiGetCountdowns,
  apiGetCoupleStreak,
  apiGetDailyCheckins,
  apiRecordDailyCheckin,
  apiTogglePostLike,
  apiUpdateLoveLanguage,
  apiUpdateNeedToday,
} from '../lib/supabase/api';

const LIKED_POSTS_CACHE_KEY = 'boundless_engagement_liked_posts_v1';

interface EngagementStoreState {
  streak: CoupleStreakRecord | null;
  checkins: DailyCheckinRecord[];
  countdowns: CoupleCountdownRecord[];
  needToday: string | null;
  loveLanguage: string | null;
  likedPostIds: Record<string, boolean>;
  loading: boolean;
  error: string | null;
  hydrate: (userId: string, partnerId?: string | null) => Promise<void>;
  syncFromProfile: (profile?: Partial<AppUser> | null) => void;
  recordRitualCheckin: (params: {
    userId: string;
    partnerId?: string | null;
    ritualType: RitualType;
    mood?: string | null;
    needToday?: string | null;
    note?: string | null;
    senderName?: string;
  }) => Promise<CoupleStreakRecord | null>;
  updateNeedToday: (
    userId: string,
    needToday: string,
    partnerId?: string | null,
    senderName?: string
  ) => Promise<void>;
  updateLoveLanguage: (userId: string, loveLanguage: string) => Promise<void>;
  addCountdown: (params: {
    userId: string;
    partnerId?: string | null;
    title: string;
    targetDate: string;
    category?: string;
  }) => Promise<CoupleCountdownRecord | null>;
  deleteCountdown: (
    id: string,
    userId?: string,
    partnerId?: string | null
  ) => Promise<void>;
  togglePostLike: (params: {
    postId: string;
    userId: string;
    partnerId?: string | null;
    senderName?: string;
  }) => Promise<boolean>;
  seedLikedPostsFromFeed: (posts: any[], userId: string) => void;
  clearError: () => void;
}

export const useEngagementStore = create<EngagementStoreState>((set, get) => ({
  streak: null,
  checkins: [],
  countdowns: [],
  needToday: null,
  loveLanguage: null,
  likedPostIds: {},
  loading: false,
  error: null,

  clearError: () => set({ error: null }),

  syncFromProfile: (profile) => {
    if (!profile) return;
    set((state) => ({
      needToday:
        profile.need_today !== undefined
          ? profile.need_today || null
          : state.needToday,
      loveLanguage:
        profile.love_language !== undefined
          ? profile.love_language || null
          : state.loveLanguage,
    }));
  },

  hydrate: async (userId, partnerId) => {
    if (!userId || userId === 'demo-user-1') return;
    set({ loading: true, error: null });
    try {
      const todayKey = getLocalDateKey();
      const [streak, checkins, countdowns, cachedLikesRaw] = await Promise.all([
        apiGetCoupleStreak(userId, partnerId),
        apiGetDailyCheckins(userId, partnerId, todayKey),
        apiGetCountdowns(userId, partnerId),
        AsyncStorage.getItem(`${LIKED_POSTS_CACHE_KEY}:${userId}`).catch(
          () => null
        ),
      ]);

      let cachedLikes: Record<string, boolean> = get().likedPostIds;
      if (cachedLikesRaw) {
        try {
          cachedLikes = { ...cachedLikes, ...JSON.parse(cachedLikesRaw) };
        } catch {
          // ignore parse errors
        }
      }

      set({
        streak,
        checkins,
        countdowns,
        likedPostIds: cachedLikes,
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: formatAppError(err),
      });
    }
  },

  recordRitualCheckin: async (params) => {
    try {
      const result = await apiRecordDailyCheckin(params);
      set((state) => {
        const dateKey = result.checkin.date_key;
        const filtered = state.checkins.filter(
          (c) =>
            !(
              c.user_id === result.checkin.user_id &&
              c.date_key === dateKey &&
              c.ritual_type === result.checkin.ritual_type
            )
        );
        return {
          checkins: [result.checkin, ...filtered],
          streak: result.streak,
          error: null,
        };
      });
      return result.streak;
    } catch (err) {
      const message = formatAppError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  updateNeedToday: async (userId, needToday, partnerId, senderName) => {
    const prev = get().needToday;
    set({ needToday, error: null });
    try {
      await apiUpdateNeedToday(
        userId,
        needToday,
        partnerId || undefined,
        senderName
      );
    } catch (err) {
      const message = formatAppError(err);
      set({ needToday: prev, error: message });
      throw new Error(message);
    }
  },

  updateLoveLanguage: async (userId, loveLanguage) => {
    const prev = get().loveLanguage;
    set({ loveLanguage, error: null });
    try {
      await apiUpdateLoveLanguage(userId, loveLanguage);
    } catch (err) {
      const message = formatAppError(err);
      set({ loveLanguage: prev, error: message });
      throw new Error(message);
    }
  },

  addCountdown: async (params) => {
    try {
      const created = await apiAddCountdown(params);
      set((state) => ({
        countdowns: [...state.countdowns, created].sort(
          (a, b) =>
            new Date(a.target_date).getTime() -
            new Date(b.target_date).getTime()
        ),
        error: null,
      }));
      return created;
    } catch (err) {
      const message = formatAppError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  deleteCountdown: async (id, userId, partnerId) => {
    const prev = get().countdowns;
    set({
      countdowns: prev.filter((c) => c.id !== id),
      error: null,
    });
    try {
      await apiDeleteCountdown(id, userId, partnerId);
    } catch (err) {
      const message = formatAppError(err);
      set({ countdowns: prev, error: message });
      throw new Error(message);
    }
  },

  seedLikedPostsFromFeed: (posts, userId) => {
    if (!Array.isArray(posts) || !userId) return;
    set((state) => {
      const next = { ...state.likedPostIds };
      let changed = false;
      for (const post of posts) {
        if (post?.id && Array.isArray(post.liked_by)) {
          const liked = post.liked_by.includes(userId);
          if (next[post.id] !== liked) {
            next[post.id] = liked;
            changed = true;
          }
        }
      }
      return changed ? { likedPostIds: next } : state;
    });
  },

  togglePostLike: async ({ postId, userId, partnerId, senderName }) => {
    const wasLiked = Boolean(get().likedPostIds[postId]);
    const optimistic = { ...get().likedPostIds, [postId]: !wasLiked };
    set({ likedPostIds: optimistic, error: null });

    try {
      const res = await apiTogglePostLike(
        postId,
        userId,
        partnerId,
        senderName
      );
      const updated = { ...get().likedPostIds, [postId]: res.liked };
      set({ likedPostIds: updated });
      AsyncStorage.setItem(
        `${LIKED_POSTS_CACHE_KEY}:${userId}`,
        JSON.stringify(updated)
      ).catch(() => {});
      return res.liked;
    } catch (err) {
      const message = formatAppError(err);
      set((state) => ({
        likedPostIds: { ...state.likedPostIds, [postId]: wasLiked },
        error: message,
      }));
      throw new Error(message);
    }
  },
}));
