import { create } from 'zustand';
import { CoupleCountdownRecord } from '../lib/engagement/streaks';

interface ReunionStore {
  reunionDate: string | null;
  anniversaryDate: string | null;
  lastSeenTogetherAt: string | null;
  countdowns: CoupleCountdownRecord[];
  error: string | null;
  setReunionDate: (date: string | null) => void;
  setAnniversaryDate: (date: string | null) => void;
  setLastSeenTogetherAt: (date: string | null) => void;
  setCountdowns: (countdowns: CoupleCountdownRecord[]) => void;
  setError: (error: string | null) => void;
}

export const useReunionStore = create<ReunionStore>((set) => ({
  reunionDate: null,
  anniversaryDate: null,
  lastSeenTogetherAt: null,
  countdowns: [],
  error: null,
  setReunionDate: (date) => set({ reunionDate: date }),
  setAnniversaryDate: (date) => set({ anniversaryDate: date }),
  setLastSeenTogetherAt: (date) => set({ lastSeenTogetherAt: date }),
  setCountdowns: (countdowns) => set({ countdowns }),
  setError: (error) => set({ error }),
}));
