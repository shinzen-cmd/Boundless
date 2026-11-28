import { create } from 'zustand';

interface ReunionStore {
  reunionDate: string | null;
  anniversaryDate: string | null;
  lastSeenTogetherAt: string | null;
  setReunionDate: (date: string | null) => void;
  setAnniversaryDate: (date: string | null) => void;
  setLastSeenTogetherAt: (date: string | null) => void;
}

export const useReunionStore = create<ReunionStore>((set) => ({
  reunionDate: null,
  anniversaryDate: null,
  lastSeenTogetherAt: null,
  setReunionDate: (date) => set({ reunionDate: date }),
  setAnniversaryDate: (date) => set({ anniversaryDate: date }),
  setLastSeenTogetherAt: (date) => set({ lastSeenTogetherAt: date }),
}));
