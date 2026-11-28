import { AppwriteDocument } from './appwrite';

export enum MomentType {
  SNAP = 'snap',
  PHOTO = 'photo',
  VIDEO = 'video',
}

export interface Moment {
  momentId: string;
  coupleId: string;
  uploadedBy: string;
  fileId: string;
  caption?: string | null;
  type: MomentType | 'snap' | 'photo' | 'video';
  expiresAt?: string | null;
  reactions?: Record<string, string> | string | null;
  createdAt: string;
}

export type MomentDocument = Moment & AppwriteDocument;

export interface CreateMomentDTO {
  coupleId: string;
  uploadedBy: string;
  fileId: string;
  caption?: string;
  type: MomentType | 'snap' | 'photo' | 'video';
  expiresAt?: string;
}
