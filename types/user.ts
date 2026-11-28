import { AppwriteDocument } from './appwrite';

export type MoodType =
  | 'happy'
  | 'loved'
  | 'playful'
  | 'romantic'
  | 'tired'
  | 'stressed'
  | 'sad'
  | 'neutral'
  | string;

export interface User {
  userId: string;
  name: string;
  email: string;
  age: number;
  avatar?: string | null;
  timezone?: string;
  mood?: MoodType | null;
  streak: number;
  lastSeen?: string | null;
  appLockEnabled: boolean;
  createdAt: string;
  expoPushToken?: string | null;
}

export type UserDocument = User & AppwriteDocument;

export interface CreateUserDTO {
  userId: string;
  name: string;
  email: string;
  age: number;
  avatar?: string;
  timezone?: string;
  mood?: MoodType;
  streak?: number;
  appLockEnabled?: boolean;
}

export interface UpdateUserDTO {
  name?: string;
  age?: number;
  avatar?: string | null;
  timezone?: string;
  mood?: MoodType | null;
  streak?: number;
  lastSeen?: string;
  appLockEnabled?: boolean;
  expoPushToken?: string | null;
}
