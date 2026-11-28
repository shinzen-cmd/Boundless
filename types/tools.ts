import { AppwriteDocument } from './appwrite';

/**
 * Love Jar Note
 */
export interface LoveJarNote {
  noteId: string;
  coupleId: string;
  authorId: string;
  content: string;
  isOpened: boolean;
  createdAt: string;
}

export type LoveJarNoteDocument = LoveJarNote & AppwriteDocument;

/**
 * Time Capsule
 */
export interface TimeCapsule {
  capsuleId: string;
  coupleId: string;
  authorId: string;
  title?: string;
  content: string;
  unlocksAt: string;
  isOpened: boolean;
  createdAt: string;
}

export type TimeCapsuleDocument = TimeCapsule & AppwriteDocument;

/**
 * Bucket List Item
 */
export interface BucketListItem {
  itemId: string;
  coupleId: string;
  addedBy: string;
  title: string;
  targetDate?: string | null;
  isCompleted: boolean;
  completedAt?: string | null;
  createdAt: string;
}

export type BucketListItemDocument = BucketListItem & AppwriteDocument;

/**
 * Decision
 */
export interface Decision {
  decisionId: string;
  coupleId: string;
  createdBy: string;
  title: string;
  options?: string[];
  winner?: string | null;
  voteUserOne?: string | null;
  voteUserTwo?: string | null;
  isFinal: boolean;
  createdAt: string;
}

export type DecisionDocument = Decision & AppwriteDocument;

/**
 * Gratitude Wall Entry
 */
export interface GratitudeEntry {
  entryId: string;
  coupleId: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export type GratitudeEntryDocument = GratitudeEntry & AppwriteDocument;

/**
 * Shared Goal
 */
export interface Goal {
  goalId: string;
  coupleId: string;
  title: string;
  targetDate?: string | null;
  progressUserOne: number;
  progressUserTwo: number;
  isCompleted: boolean;
  completedAt?: string | null;
  createdAt: string;
}

export type GoalDocument = Goal & AppwriteDocument;

/**
 * Dream Journal Entry
 */
export interface DreamEntry {
  dreamId: string;
  coupleId: string;
  authorId: string;
  content: string;
  dreamText?: string;
  mood?: string;
  reactions?: Record<string, string[]>;
  createdAt: string;
}

export type DreamEntryDocument = DreamEntry & AppwriteDocument;

/**
 * Relationship Constitution
 */
export interface Constitution {
  constitutionId: string;
  coupleId: string;
  content: string;
  signedByUserOne: boolean;
  signedByUserTwo: boolean;
  version?: number;
  proposedEdit?: string | null;
  proposedBy?: string | null;
  signatureOne?: string | null;
  signatureTwo?: string | null;
  lastUpdated?: string | null;
  createdAt: string;
}

export type ConstitutionDocument = Constitution & AppwriteDocument;

/**
 * Countdown
 */
export interface Countdown {
  countdownId: string;
  coupleId: string;
  createdBy?: string;
  title: string;
  targetDate: string;
  createdAt: string;
}

export type CountdownDocument = Countdown & AppwriteDocument;

/**
 * Heartbeat Ping
 */
export interface Heartbeat {
  heartbeatId: string;
  coupleId: string;
  senderId: string;
  bpm: number;
  createdAt: string;
}

export type HeartbeatDocument = Heartbeat & AppwriteDocument;

/**
 * Miss You Ping
 */
export interface MissYouPing {
  pingId: string;
  coupleId: string;
  senderId: string;
  createdAt: string;
}

export type MissYouPingDocument = MissYouPing & AppwriteDocument;

/**
 * Couple Mini-Games
 */
export enum GameType {
  CHESS = 'chess',
  CHECKERS = 'checkers',
  UNO = 'uno',
  TRUTH_DARE = 'truth_dare',
  WOULD_YOU_RATHER = 'would_you_rather',
  COMPATIBILITY = 'compatibility',
}

export interface GameSession {
  sessionId: string;
  coupleId: string;
  gameType: GameType | 'chess' | 'checkers' | 'uno' | 'truth_dare' | 'would_you_rather' | 'compatibility';
  state: string;
  currentTurn?: string | null;
  winner?: string | null;
  createdAt: string;
}

export type GameSessionDocument = GameSession & AppwriteDocument;

/**
 * Couple Yearbook
 */
export interface Yearbook {
  yearbookId: string;
  coupleId: string;
  year: number;
  fileId?: string | null;
  generatedAt?: string | null;
  createdAt: string;
}

export type YearbookDocument = Yearbook & AppwriteDocument;
