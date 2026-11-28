import { create } from 'zustand';
import {
  DEMO_ALBUM_PHOTOS,
  DEMO_BUCKET_LIST,
  DEMO_LOVE_JAR_NOTES,
  DEMO_MESSAGES,
  DEMO_PARTNER_ANSWER,
} from '../utils/demoUser';

export interface DemoMoment {
  id: string;
  user_id?: string;
  text: string;
  image_url?: string | null;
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
  addMessage: (msg: any) => void;
  updateMessageReactions: (messageId: string, reactions: any[]) => void;
  addNote: (note: any) => void;
  openNote: (noteId: string) => void;
  togglePinNote: (noteId: string) => void;
  deleteNote: (noteId: string) => void;
  addMoment: (moment: DemoMoment) => void;
  addPing: (ping: DemoPing) => void;
  setMyAnswer: (answer: DemoAnswer | null) => void;
  addBucketItem: (item: DemoBucketItem) => void;
  toggleBucketItem: (id: string) => void;
  deleteBucketItem: (id: string) => void;
  addAlbumPhoto: (photo: DemoAlbumPhoto) => void;
  toggleAlbumFavorite: (id: string) => void;
  toggleAlbumYearbook: (id: string) => void;
  deleteAlbumPhoto: (id: string) => void;
}

export const useDemoStore = create<DemoStoreState>((set) => ({
  messages: DEMO_MESSAGES,
  notes: DEMO_LOVE_JAR_NOTES,
  moments: [],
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
  addMessage: (msg) =>
    set((state) => ({ messages: [...state.messages, msg] })),
  updateMessageReactions: (messageId, reactions) =>
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId ? { ...m, reactions } : m
      ),
    })),
  addNote: (note) =>
    set((state) => ({ notes: [note, ...state.notes] })),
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
  addPing: (ping) =>
    set((state) => ({ pings: [ping, ...state.pings] })),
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
}));
