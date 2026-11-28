import { AppwriteDocument } from './appwrite';

export interface Couple {
  coupleId: string;
  userOneId: string;
  userTwoId: string;
  linkCode: string;
  encryptionKey: string;
  anniversary?: string | null;
  coupleGoals?: string[] | string | null;
  createdAt: string;
}

export type CoupleDocument = Couple & AppwriteDocument;

export interface CreateCoupleDTO {
  userOneId: string;
  userTwoId?: string;
  linkCode: string;
  encryptionKey: string;
  anniversary?: string;
  coupleGoals?: string[];
}

export interface JoinCoupleDTO {
  userTwoId: string;
  linkCode: string;
}
