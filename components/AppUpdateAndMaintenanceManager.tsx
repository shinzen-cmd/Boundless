import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  AppState,
} from 'react-native';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { DownloadCloud, Heart, RefreshCw, Wrench, X } from 'lucide-react-native';
import { supabase } from '../lib/supabase/client';
import { formatAppError } from '../lib/errors';
import { THEME } from '../constants/theme';
import releaseMeta from '../release.json';
import { showToast } from './ui/Toast';

interface AppConfigState {
  latest_version?: string | null;
  version_code?: number | null;
  maintenance_mode?: boolean;
  maintenance_title?: string | null;
  maintenance_message?: string | null;
  apk_download_url?: string | null;
  release_notes?: { title?: string; description?: string }[] | null;
}

const CURRENT_VERSION_CODE =
  (Constants.expoConfig?.android?.versionCode as number | undefined) ||
  releaseMeta.versionCode ||
  6;

const CURRENT_VERSION =
  Constants.expoConfig?.version || releaseMeta.version || '1.5.0';

function parseVersionScore(ver?: string | null): number {
  if (!ver) return 0;
  const parts = ver
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  return (parts[0] || 0) * 10000 + (parts[1] || 0) * 100 + (parts[2] || 0);
}

export function AppUpdateAndMaintenanceManager() {
  const [config, setConfig] = useState<AppConfigState | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const fetchingRef = useRef(false);

  const checkLiveConfig = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setChecking(true);
    try {
      // 1. Live Supabase app_config row (powers instant real-time maintenance + OTA metadata)
      const { data, error } = await supabase
        .from('app_config')
        .select('*')
        .eq('id', 'global')
        .maybeSingle();

      if (!error && data) {
        setConfig(data);
        const remoteCode = Number(data.version_code || 0);
        const remoteVer = data.latest_version || null;
        const isNewer =
          remoteCode > CURRENT_VERSION_CODE ||
          (remoteVer &&
            parseVersionScore(remoteVer) > parseVersionScore(CURRENT_VERSION));

        if (isNewer && !data.maintenance_mode && dismissedVersion !== remoteVer) {
          setUpdateModalVisible(true);
        }
      } else if (releaseMeta.githubRepo) {
        // 2. Direct GitHub raw release.json fallback if app_config table isn't created yet
        const rawUrl = `https://raw.githubusercontent.com/${releaseMeta.githubRepo}/main/release.json?t=${Date.now()}`;
        const res = await fetch(rawUrl);
        if (res.ok) {
          const remote = await res.json();
          const isNewer =
            Number(remote.versionCode || 0) > CURRENT_VERSION_CODE ||
            parseVersionScore(remote.version) > parseVersionScore(CURRENT_VERSION);
          if (isNewer && dismissedVersion !== remote.version) {
            setConfig({
              latest_version: remote.version,
              version_code: remote.versionCode,
              maintenance_mode: false,
              apk_download_url: remote.apkDownloadUrl || null,
              release_notes: remote.highlights || [],
            });
            setUpdateModalVisible(true);
          }
        }
      }
    } catch {
      // Non-blocking background check
    } finally {
      fetchingRef.current = false;
      setChecking(false);
    }
  }, [dismissedVersion]);

  useEffect(() => {
    checkLiveConfig();

    const channel = supabase
      .channel('public:app_config')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'app_config',
          filter: 'id=eq.global',
        },
        (payload) => {
          const next = payload.new as AppConfigState | undefined;
          if (!next) return;
          setConfig(next);
          const remoteCode = Number(next.version_code || 0);
          const remoteVer = next.latest_version || null;
          const isNewer =
            remoteCode > CURRENT_VERSION_CODE ||
            (remoteVer &&
              parseVersionScore(remoteVer) > parseVersionScore(CURRENT_VERSION));
          if (isNewer && !next.maintenance_mode && dismissedVersion !== remoteVer) {
            setUpdateModalVisible(true);
          }
        }
      )
      .subscribe();

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkLiveConfig();
      }
    });

    const pollInterval = setInterval(checkLiveConfig, 60000);

    return () => {
      supabase.removeChannel(channel);
      appSub.remove();
      clearInterval(pollInterval);
    };
  }, [checkLiveConfig, dismissedVersion]);

  const handleDownloadUpdate = async () => {
    const url =
      config?.apk_download_url ||
      releaseMeta.apkDownloadUrl ||
      (releaseMeta.githubRepo
        ? `https://github.com/${releaseMeta.githubRepo}/releases/latest`
        : '');

    if (!url) {
      showToast('No release download URL configured yet.', 'info');
      return;
    }

    try {
      await Linking.openURL(url);
    } catch (err) {
      showToast(formatAppError(err), 'error');
    }
  };

  const maintenanceActive = Boolean(config?.maintenance_mode);

  return (
    <>
      {maintenanceActive ? (
        <View style={styles.maintenanceOverlay}>
          <View style={styles.maintenanceCard}>
            <View style={styles.maintenanceIcon}>
              <Wrench size={24} color="#FFFFFF" strokeWidth={1.9} />
            </View>
            <Text style={styles.maintenanceEyebrow}>UPDATING BOUNDLESS</Text>
            <Text style={styles.maintenanceTitle}>
              {config?.maintenance_title || 'Maintenance in progress'}
            </Text>
            <Text style={styles.maintenanceBody}>
              {config?.maintenance_message ||
                'We are publishing a fresh update right now. Your messages and memories stay safe, and access will resume automatically in a moment.'}
            </Text>

            <TouchableOpacity
              style={styles.retryBtn}
              onPress={checkLiveConfig}
              disabled={checking}
              activeOpacity={0.85}
            >
              {checking ? (
                <ActivityIndicator size="small" color={THEME.colors.brand} />
              ) : (
                <>
                  <RefreshCw size={14} color={THEME.colors.brand} />
                  <Text style={styles.retryBtnText}>Check status</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      <Modal
        visible={updateModalVisible && !maintenanceActive}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setDismissedVersion(config?.latest_version || null);
          setUpdateModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.updateCard}>
            <View style={styles.updateHeader}>
              <View style={styles.updateBadge}>
                <Heart
                  size={11}
                  color={THEME.colors.brand}
                  fill={THEME.colors.brand}
                />
                <Text style={styles.updateBadgeText}>
                  UPDATE v{config?.latest_version || 'NEW'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setDismissedVersion(config?.latest_version || null);
                  setUpdateModalVisible(false);
                }}
                style={styles.closeBtn}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            <Text style={styles.updateTitle}>A fresh update is ready</Text>
            <Text style={styles.updateSub}>
              Install the latest Boundless build to get new improvements right
              away.
            </Text>

            {Array.isArray(config?.release_notes) &&
            config.release_notes.length > 0 ? (
              <View style={styles.notesBox}>
                {config.release_notes.slice(0, 4).map((note, idx) => (
                  <Text key={idx} style={styles.noteLine}>
                    • {note.title || note.description}
                  </Text>
                ))}
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.updatePrimaryBtn}
              onPress={handleDownloadUpdate}
              activeOpacity={0.86}
            >
              <DownloadCloud size={16} color="#FFFFFF" />
              <Text style={styles.updatePrimaryText}>
                {Platform.OS === 'android' ? 'Download Update' : 'View Update'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  maintenanceOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: THEME.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 9996,
  },
  maintenanceCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 26,
    alignItems: 'center',
    ...THEME.shadow.elevated,
  },
  maintenanceIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  maintenanceEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: THEME.colors.brand,
    marginBottom: 6,
  },
  maintenanceTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 22,
    fontWeight: '600',
    color: THEME.colors.ink,
    textAlign: 'center',
    marginBottom: 8,
  },
  maintenanceBody: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30, 16, 21, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  updateCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 20,
    ...THEME.shadow.elevated,
  },
  updateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  updateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
  },
  updateBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: THEME.colors.brand,
    letterSpacing: 0.8,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 21,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  updateSub: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 20,
    marginBottom: 14,
  },
  notesBox: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 12,
    marginBottom: 16,
    gap: 6,
  },
  noteLine: {
    fontSize: 12.5,
    color: THEME.colors.ink,
    lineHeight: 18,
  },
  updatePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
  },
  updatePrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
