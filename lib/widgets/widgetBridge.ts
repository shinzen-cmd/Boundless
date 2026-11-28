import { NativeModules, Platform } from 'react-native';

export interface WidgetSyncPayload {
  myName?: string;
  myCity?: string;
  partnerName?: string;
  partnerMood?: string;
  partnerCity?: string;
  partnerTimezone?: string;
  distanceText?: string | null;
  anniversaryDate?: string | null;
  reunionDate?: string | null;
  latestPhotoUrl?: string | null;
  latestPhotoCaption?: string | null;
  latestPhotoTime?: string | null;
  lastPulseTime?: string | null;
  isPaired: boolean;
  userId?: string | null;
  partnerId?: string | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

interface NativeWidgetModule {
  updateWidgetData?: (jsonPayload: string) => void;
  refreshWidgets?: () => void;
  syncWidgetsFromServer?: () => void;
  clearWidgetData?: () => void;
}

function getNativeModule(): NativeWidgetModule | null {
  if (Platform.OS === 'web') return null;
  return (NativeModules.BoundlessWidget as NativeWidgetModule) || null;
}

/**
 * Syncs non-sensitive display metadata to native Android & iOS Home Screen Widgets.
 * Plaintext E2EE chat messages and letters are never passed to widget storage.
 */
export function syncWidgetState(payload: WidgetSyncPayload): void {
  const mod = getNativeModule();
  if (!mod?.updateWidgetData) return;
  try {
    mod.updateWidgetData(JSON.stringify(payload));
  } catch {
    // ignore widget sync errors cleanly
  }
}

export function refreshWidgetsNow(): void {
  const mod = getNativeModule();
  if (!mod?.refreshWidgets) return;
  try {
    mod.refreshWidgets();
  } catch {
    // ignore
  }
}

export function syncWidgetsFromServer(): void {
  const mod = getNativeModule();
  if (!mod?.syncWidgetsFromServer) return;
  try {
    mod.syncWidgetsFromServer();
  } catch {
    // ignore
  }
}

export function clearWidgetState(): void {
  const mod = getNativeModule();
  if (!mod?.clearWidgetData) return;
  try {
    mod.clearWidgetData();
  } catch {
    // ignore
  }
}
