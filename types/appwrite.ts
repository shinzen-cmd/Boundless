/**
 * Appwrite base types and generic response wrappers
 */

export interface AppwriteDocument {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  $permissions: string[];
  $collectionId: string;
  $databaseId: string;
}

export interface DocumentList<T> {
  total: number;
  documents: T[];
}

export interface PaginatedResponse<T> {
  total: number;
  documents: T[];
  hasMore?: boolean;
}

export interface RealtimePayload<T> {
  events: string[];
  channels: string[];
  timestamp: number | string;
  payload: T;
  subscriptions?: string[];
}

export interface AppwriteUser {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  name: string;
  email: string;
  phone?: string;
  emailVerification: boolean;
  phoneVerification: boolean;
  status: boolean;
  labels: string[];
  accessedAt: string;
  prefs: Record<string, any>;
}
