import { AppwriteDocument } from './appwrite';

export enum MessageType {
  TEXT = 'text',
  VOICE = 'voice',
  IMAGE = 'image',
  REACTION = 'reaction',
}

export interface MessageReaction {
  emoji: string;
  userId: string;
  createdAt: string;
}

export interface Message {
  messageId: string;
  coupleId: string;
  senderId: string;
  type: MessageType | 'text' | 'voice' | 'image' | 'reaction';
  content: string;
  replyTo?: string | null;
  reactions?: string | MessageReaction[] | Record<string, string> | null;
  isRead: boolean;
  expiresAt?: string | null;
  createdAt: string;
  // Optional metadata for rich media messages
  fileId?: string | null;
  audioDuration?: number | null;
}

export type MessageDocument = Message & AppwriteDocument;

export interface SendMessageDTO {
  coupleId: string;
  senderId: string;
  type: MessageType | 'text' | 'voice' | 'image' | 'reaction';
  content: string;
  replyTo?: string;
  expiresAt?: string;
  fileId?: string;
  audioDuration?: number;
}
