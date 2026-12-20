import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Platform,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  AppState,
} from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import * as Haptics from 'expo-haptics';
import { Heart, Lock, Delete } from 'lucide-react-native';
import * as SecureStore from '../utils/storage';
import { useAuth } from '../utils/auth/useAuth';
import {
  getRouteForNotification,
  NotificationRouteTarget,
  registerForLocalNotifications,
  scheduleDailyQuestionReminder,
  scheduleEveningCheckinReminder,
  scheduleReunionReminders,
} from '../utils/notifications';
import {
  registerForPushNotificationsAsync,
  subscribeToPartnerRealtimeAlerts,
  subscribeToSessionSync,
} from '../lib/notifications';
import { formatAppError } from '../lib/errors';
import { syncWidgetsFromServer } from '../lib/widgets/widgetBridge';
import { ensureUserIdentityKey } from '../lib/supabase/api';
import {
  getBiometricLockEnabled,
  getScreenshotBlockEnabled,
  hasAppPin,
  verifyAppPin,
} from '../lib/encryption/storage';
import { THEME } from '../constants/theme';
import { Toast } from '../components/ui/Toast';
import { AppUpdateAndMaintenanceManager } from '../components/AppUpdateAndMaintenanceManager';
import { SEEN_WHATS_NEW_KEY } from './whats-new';
import releaseMeta from '../release.json';

SplashScreen.preventAutoHideAsync().catch(() => {});

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const isUnsupportedNotifEnv =
  Platform.OS === 'web' || (Platform.OS === 'android' && isExpoGo);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['bio', '0', 'del'],
];

const UNLOCK_COOLDOWN_MS = 12000;
const MIN_BACKGROUND_LOCK_MS = 1500;

export default function RootLayout() {
  const { initiate, isReady } = useAuth();
  const notifListener = useRef<any>(null);
  const responseListener = useRef<any>(null);
  const realtimeUnsubRef = useRef<(() => void) | null>(null);
  const activeRealtimePairRef = useRef<string | null>(null);

  const wasBackgroundRef = useRef(false);
  const backgroundedAtRef = useRef(0);
  const unlockCooldownUntilRef = useRef(0);
  const authenticatingRef = useRef(false);
  const lockedRef = useRef(false);
  const whatsNewCheckedRef = useRef(false);
  const handledNotifIdsRef = useRef<Set<string>>(new Set());
  const pendingNotifRouteRef = useRef<NotificationRouteTarget | null>(null);
  const hasUserRef = useRef(false);
  const isReadyRef = useRef(false);
  isReadyRef.current = isReady;

  const [locked, setLocked] = useState(false);
  const [privacyCurtain, setPrivacyCurtain] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [biometricActive, setBiometricActive] = useState(false);
  const [showPinPad, setShowPinPad] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');

  const updateLockedState = useCallback((next: boolean) => {
    lockedRef.current = next;
    setLocked(next);
  }, []);

  const flushPendingNotificationRoute = useCallback(() => {
    if (
      !isReadyRef.current ||
      lockedRef.current ||
      !hasUserRef.current ||
      !pendingNotifRouteRef.current
    ) {
      return;
    }
    const target = pendingNotifRouteRef.current;
    pendingNotifRouteRef.current = null;
    setTimeout(() => {
      try {
        router.push(target as any);
      } catch (e) {
        console.warn('Navigation from notification failed:', formatAppError(e));
      }
    }, 120);
  }, []);

  const handleNotificationResponse = useCallback(
    (response: any) => {
      if (!response?.notification) return;
      const identifier = response.notification?.request?.identifier;
      if (identifier && handledNotifIdsRef.current.has(identifier)) {
        return;
      }
      const route = getRouteForNotification(response.notification);
      if (!route) return;
      if (identifier) {
        handledNotifIdsRef.current.add(identifier);
      }
      pendingNotifRouteRef.current = route;
      flushPendingNotificationRoute();
    },
    [flushPendingNotificationRoute]
  );

  const markUnlocked = useCallback(() => {
    unlockCooldownUntilRef.current = Date.now() + UNLOCK_COOLDOWN_MS;
    wasBackgroundRef.current = false;
    setPrivacyCurtain(false);
    updateLockedState(false);
    setShowPinPad(false);
    setPinEntry('');
    setPinError('');
    flushPendingNotificationRoute();
  }, [updateLockedState, flushPendingNotificationRoute]);

  const promptBiometricUnlock = useCallback(async () => {
    if (Platform.OS === 'web' || authenticatingRef.current) return;
    authenticatingRef.current = true;
    try {
      const [hasHardware, enrolled, bioOn, pinOn] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        getBiometricLockEnabled(),
        hasAppPin(),
      ]);
      setBiometricActive(bioOn);
      setPinConfigured(pinOn);

      if (!bioOn) {
        if (pinOn) {
          setShowPinPad(true);
        } else {
          markUnlocked();
        }
        return;
      }

      if (!hasHardware || !enrolled) {
        if (pinOn) {
          setShowPinPad(true);
        } else {
          markUnlocked();
        }
        return;
      }

      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Boundless',
        fallbackLabel: pinOn ? 'Use App PIN' : 'Use Passcode',
      });

      if (res.success) {
        markUnlocked();
      } else if (pinOn) {
        setShowPinPad(true);
      }
    } catch {
      if (await hasAppPin()) {
        setShowPinPad(true);
      }
    } finally {
      // Clear background bounce flag caused by Android OS biometric modal closing
      wasBackgroundRef.current = false;
      setPrivacyCurtain(false);
      setTimeout(() => {
        authenticatingRef.current = false;
      }, 450);
    }
  }, [markUnlocked]);

  const syncUserSessionServices = useCallback(async () => {
    try {
      const stored = await SecureStore.getItemAsync('couple_app_user').catch(
        () => null
      );
      const parsed = stored ? JSON.parse(stored) : null;
      const userId = parsed?.id;
      hasUserRef.current = Boolean(userId);

      if (userId && userId !== 'demo-user-1') {
        ensureUserIdentityKey(userId).catch(() => {});
        await registerForPushNotificationsAsync(userId).catch(() => {});

        const pairKey = parsed?.partner_id
          ? `${userId}:${parsed.partner_id}`
          : null;

        if (pairKey && Platform.OS !== 'web' && activeRealtimePairRef.current !== pairKey) {
          realtimeUnsubRef.current?.();
          activeRealtimePairRef.current = pairKey;
          realtimeUnsubRef.current = subscribeToPartnerRealtimeAlerts(
            userId,
            parsed.partner_id,
            parsed.partner_name || 'Partner',
            () => {
              syncWidgetsFromServer();
            }
          );
        } else if (!pairKey) {
          realtimeUnsubRef.current?.();
          realtimeUnsubRef.current = null;
          activeRealtimePairRef.current = null;
        }
      }
      flushPendingNotificationRoute();
    } catch {
      // non-fatal
    }
  }, [flushPendingNotificationRoute]);

  const handlePinDigit = async (digit: string) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setPinError('');
    if (digit === 'del') {
      setPinEntry((prev) => prev.slice(0, -1));
      return;
    }
    if (digit === 'bio') {
      if (biometricActive) {
        promptBiometricUnlock();
      }
      return;
    }
    const next = `${pinEntry}${digit}`.slice(0, 6);
    setPinEntry(next);
    if (next.length === 6) {
      const ok = await verifyAppPin(next);
      if (ok) {
        markUnlocked();
      } else {
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
            () => {}
          );
        }
        setPinError('Incorrect passcode. Try again.');
        setPinEntry('');
      }
    }
  };

  useEffect(() => {
    initiate();
  }, [initiate]);

  useEffect(() => {
    if (!isReady) return;
    SplashScreen.hideAsync().catch(() => {});

    const bootstrapSecurityAndNotifs = async () => {
      try {
        await syncUserSessionServices();

        const stored = await SecureStore.getItemAsync('couple_app_user').catch(
          () => null
        );
        const parsed = stored ? JSON.parse(stored) : null;
        const userId = parsed?.id;

        if (Platform.OS !== 'web') {
          const [blockScreens, bioEnabled, pinEnabled] = await Promise.all([
            getScreenshotBlockEnabled(),
            getBiometricLockEnabled(),
            hasAppPin(),
          ]);
          setBiometricActive(bioEnabled);
          setPinConfigured(pinEnabled);

          if (blockScreens) {
            await ScreenCapture.preventScreenCaptureAsync().catch(() => {});
          } else {
            await ScreenCapture.allowScreenCaptureAsync().catch(() => {});
          }

          if (
            (bioEnabled || pinEnabled) &&
            userId &&
            userId !== 'demo-user-1'
          ) {
            updateLockedState(true);
            setShowPinPad(!bioEnabled && pinEnabled);
            if (bioEnabled) {
              promptBiometricUnlock();
            }
          } else {
            flushPendingNotificationRoute();
          }

          registerForLocalNotifications()
            .then((granted) => {
              if (granted) {
                scheduleDailyQuestionReminder().catch(() => {});
                scheduleEveningCheckinReminder().catch(() => {});
                if (parsed?.reunion_date) {
                  scheduleReunionReminders(parsed.reunion_date).catch(() => {});
                }
              }
            })
            .catch(() => {});

          if (!whatsNewCheckedRef.current && userId && userId !== 'demo-user-1') {
            whatsNewCheckedRef.current = true;
            const seenVer = await SecureStore.getItemAsync(SEEN_WHATS_NEW_KEY).catch(
              () => null
            );
            if (seenVer !== releaseMeta.version) {
              setTimeout(() => {
                router.push('/whats-new' as any);
              }, 900);
            }
          }
        }
      } catch (e) {
        console.warn('Bootstrap error:', formatAppError(e));
      }
    };

    bootstrapSecurityAndNotifs();

    const unsubSession = subscribeToSessionSync(() => {
      syncUserSessionServices();
    });

    return () => {
      unsubSession();
    };
  }, [
    isReady,
    promptBiometricUnlock,
    syncUserSessionServices,
    updateLockedState,
    flushPendingNotificationRoute,
  ]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const sub = AppState.addEventListener('change', async (nextState) => {
      // Never lock or drop a curtain while system BiometricPrompt is open
      if (authenticatingRef.current) {
        if (nextState === 'active') {
          setPrivacyCurtain(false);
          wasBackgroundRef.current = false;
        }
        return;
      }

      if (nextState === 'inactive' || nextState === 'background') {
        const [bioEnabled, pinEnabled] = await Promise.all([
          getBiometricLockEnabled(),
          hasAppPin(),
        ]);
        if (bioEnabled || pinEnabled) {
          setPrivacyCurtain(true);
        }
        if (nextState === 'background') {
          wasBackgroundRef.current = true;
          backgroundedAtRef.current = Date.now();
        }
        return;
      }

      if (nextState === 'active') {
        setPrivacyCurtain(false);
        syncUserSessionServices();

        const elapsedInBackground = Date.now() - backgroundedAtRef.current;
        const pastCooldown = Date.now() > unlockCooldownUntilRef.current;

        if (
          wasBackgroundRef.current &&
          !lockedRef.current &&
          pastCooldown &&
          elapsedInBackground > MIN_BACKGROUND_LOCK_MS
        ) {
          wasBackgroundRef.current = false;
          const stored = await SecureStore.getItemAsync('couple_app_user').catch(
            () => null
          );
          const parsed = stored ? JSON.parse(stored) : null;
          const userId = parsed?.id;
          if (!userId || userId === 'demo-user-1') return;

          const [bioEnabled, pinEnabled] = await Promise.all([
            getBiometricLockEnabled(),
            hasAppPin(),
          ]);
          setBiometricActive(bioEnabled);
          setPinConfigured(pinEnabled);
          if (bioEnabled || pinEnabled) {
            updateLockedState(true);
            setShowPinPad(!bioEnabled && pinEnabled);
            if (bioEnabled) {
              promptBiometricUnlock();
            }
          }
        } else {
          wasBackgroundRef.current = false;
        }
      }
    });

    return () => {
      sub.remove();
    };
  }, [promptBiometricUnlock, syncUserSessionServices, updateLockedState]);

  useEffect(() => {
    if (!isUnsupportedNotifEnv) {
      try {
        const Notifications = require('expo-notifications');
        notifListener.current = Notifications.addNotificationReceivedListener(
          (notification: any) => {
            const type = notification.request.content.data?.type;
            if (type === 'status' || type === 'ping' || type === 'mood') {
              syncWidgetsFromServer();
            }
          }
        );

        responseListener.current =
          Notifications.addNotificationResponseReceivedListener((response: any) => {
            handleNotificationResponse(response);
          });

        if (Notifications.getLastNotificationResponseAsync) {
          Notifications.getLastNotificationResponseAsync()
            .then((response: any) => {
              if (response) {
                handleNotificationResponse(response);
              }
            })
            .catch(() => {});
        }
      } catch (e) {
        console.warn('Failed to attach notification listeners:', formatAppError(e));
      }
    }

    return () => {
      if (notifListener.current?.remove) {
        notifListener.current.remove();
      }
      if (responseListener.current?.remove) {
        responseListener.current.remove();
      }
      realtimeUnsubRef.current?.();
    };
  }, [handleNotificationResponse]);

  if (!isReady) return null;

  const appTree = (
    <GestureHandlerRootView style={styles.rootFlex}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: THEME.colors.bg },
        }}
        initialRouteName="index"
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="verify" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="publish" options={{ presentation: 'modal' }} />
        <Stack.Screen name="doodle" options={{ presentation: 'modal' }} />
        <Stack.Screen name="heartbeat" />
        <Stack.Screen name="bucketlist" />
        <Stack.Screen name="play" />
        <Stack.Screen name="whats-new" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
      </Stack>

      {privacyCurtain && !locked && Platform.OS !== 'web' ? (
        <View style={styles.curtainOverlay} pointerEvents="none">
          <View style={styles.lockBrandMark}>
            <Heart size={26} color="#FFFFFF" strokeWidth={2} />
          </View>
          <Text style={styles.curtainWordmark}>Boundless</Text>
        </View>
      ) : null}

      {locked && Platform.OS !== 'web' ? (
        <View style={styles.lockOverlay}>
          <View style={styles.lockBrandMark}>
            <Heart size={26} color="#FFFFFF" strokeWidth={2} />
          </View>
          <Text style={styles.lockTitle}>Boundless is locked</Text>
          <Text style={styles.lockSub}>
            {showPinPad
              ? 'Enter your 6-digit app passcode.'
              : 'Authenticate to view your private messages and letters.'}
          </Text>

          {showPinPad ? (
            <View style={styles.pinWrap}>
              <View style={styles.pinDotsRow}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <View
                    key={i}
                    style={[
                      styles.pinDot,
                      i < pinEntry.length && styles.pinDotFilled,
                    ]}
                  />
                ))}
              </View>
              {pinError ? (
                <Text style={styles.pinErrorText}>{pinError}</Text>
              ) : null}

              <View style={styles.keypad}>
                {KEYPAD_ROWS.map((row, rIdx) => (
                  <View key={rIdx} style={styles.keypadRow}>
                    {row.map((key) => {
                      const isEmptyBio = key === 'bio' && !biometricActive;
                      if (isEmptyBio) {
                        return <View key={key} style={styles.keySpacer} />;
                      }
                      return (
                        <TouchableOpacity
                          key={key}
                          style={styles.keyBtn}
                          onPress={() => handlePinDigit(key)}
                          activeOpacity={0.7}
                        >
                          {key === 'del' ? (
                            <Delete size={19} color={THEME.colors.ink} />
                          ) : key === 'bio' ? (
                            <Lock size={17} color={THEME.colors.brand} />
                          ) : (
                            <Text style={styles.keyText}>{key}</Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.lockActionsCol}>
              <TouchableOpacity
                style={styles.unlockBtn}
                onPress={promptBiometricUnlock}
                activeOpacity={0.85}
              >
                <Lock size={15} color="#FFFFFF" />
                <Text style={styles.unlockBtnText}>Unlock</Text>
              </TouchableOpacity>

              {pinConfigured ? (
                <TouchableOpacity
                  style={styles.pinSwitchBtn}
                  onPress={() => setShowPinPad(true)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.pinSwitchText}>Use 6-digit PIN</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </View>
      ) : null}

      <AppUpdateAndMaintenanceManager />
      <Toast />
    </GestureHandlerRootView>
  );

  return (
    <QueryClientProvider client={queryClient}>
      {Platform.OS === 'web' ? (
        <View style={styles.webShell}>
          <View style={styles.webFrame}>{appTree}</View>
        </View>
      ) : (
        appTree
      )}
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  rootFlex: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  webShell: {
    flex: 1,
    backgroundColor: THEME.colors.webBackdrop,
    alignItems: 'center',
  },
  webFrame: {
    width: '100%',
    maxWidth: 440,
    flex: 1,
    backgroundColor: THEME.colors.bg,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: THEME.colors.borderStrong,
    overflow: 'hidden',
  },
  curtainOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: THEME.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9997,
  },
  curtainWordmark: {
    fontFamily: THEME.fonts.serif,
    fontSize: 22,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  lockOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: THEME.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    zIndex: 9998,
  },
  lockBrandMark: {
    width: 60,
    height: 60,
    borderRadius: 17,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    ...THEME.shadow.elevated,
  },
  lockTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 22,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  lockSub: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  lockActionsCol: {
    alignItems: 'center',
    gap: 14,
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: THEME.radii.pill,
  },
  unlockBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  pinSwitchBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  pinSwitchText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  pinWrap: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 280,
  },
  pinDotsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  pinDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  pinErrorText: {
    fontSize: 12,
    color: THEME.colors.danger,
    marginBottom: 8,
  },
  keypad: {
    width: '100%',
    marginTop: 8,
    gap: 10,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  keyBtn: {
    flex: 1,
    height: 54,
    borderRadius: 16,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...THEME.shadow.card,
  },
  keySpacer: {
    flex: 1,
    height: 54,
  },
  keyText: {
    fontSize: 20,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
});
