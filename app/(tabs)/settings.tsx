import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Modal,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../../utils/storage';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import {
  Camera,
  CalendarDays,
  LogOut,
  Save,
  User,
  ShieldCheck,
  FileText,
  ChevronRight,
  Copy,
  Check,
  Link2,
  Lock,
  EyeOff,
  RefreshCw,
  Unlink,
  AlertTriangle,
  X,
  Bell,
  Heart,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { Calendar } from 'react-native-calendars';
import { differenceInDays, format } from 'date-fns';
import { sendSelfTestNotification } from '../../lib/notifications';
import {
  apiGetMe,
  apiRotatePairingCode,
  apiUnpair,
  apiUpdateProfile,
  apiUploadFile,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { LOVE_LANGUAGES } from '../../lib/engagement/streaks';
import { useEngagementStore } from '../../stores/useEngagementStore';
import { useDemoStore } from '../../stores/useDemoStore';
import {
  supabase,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
} from '../../lib/supabase/client';
import { useReunionStore } from '../../stores/useReunionStore';
import { THEME } from '../../constants/theme';
import { showToast } from '../../components/ui/Toast';
import {
  syncWidgetState,
  refreshWidgetsNow,
  clearWidgetState,
} from '../../lib/widgets/widgetBridge';
import { scheduleReunionReminders } from '../../utils/notifications';
import { computeCityDistanceKm, formatDistanceKm } from '../../utils/coupleMetrics';
import { computeSafetyNumber } from '../../lib/encryption/e2e';
import {
  clearAppPin,
  getBiometricLockEnabled,
  getOrCreateIdentityKeyPair,
  getScreenshotBlockEnabled,
  hasAppPin,
  setAppPin,
  setBiometricLockEnabled,
  setScreenshotBlockEnabled,
} from '../../lib/encryption/storage';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [name, setName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedAnniversaryDate, setSelectedAnniversaryDate] = useState('');
  const [selectedLastSeenDate, setSelectedLastSeenDate] = useState('');
  const [calendarTarget, setCalendarTarget] = useState<
    'reunion' | 'anniversary' | 'last_seen' | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);
  const [unpairing, setUnpairing] = useState(false);

  // Crypto & device privacy states
  const [myPublicKey, setMyPublicKey] = useState<string | null>(null);
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [copiedSafety, setCopiedSafety] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [screenshotBlocked, setScreenshotBlocked] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [showCountdownModal, setShowCountdownModal] = useState(false);
  const [countdownTitle, setCountdownTitle] = useState('');
  const [countdownCategory, setCountdownCategory] = useState('Trip');
  const [countdownDateStr, setCountdownDateStr] = useState('');
  const [savingCountdown, setSavingCountdown] = useState(false);

  const setReunionDate = useReunionStore((state) => state.setReunionDate);
  const setAnniversaryDate = useReunionStore(
    (state) => state.setAnniversaryDate
  );
  const setLastSeenTogetherAt = useReunionStore(
    (state) => state.setLastSeenTogetherAt
  );

  const demoLoveLanguage = useDemoStore((state) => state.loveLanguage);
  const demoPartnerLoveLanguage = useDemoStore(
    (state) => state.partnerLoveLanguage
  );
  const demoCountdowns = useDemoStore((state) => state.countdowns);
  const setDemoLoveLanguage = useDemoStore((state) => state.setLoveLanguage);
  const addDemoCountdown = useDemoStore((state) => state.addCountdown);
  const deleteDemoCountdown = useDemoStore((state) => state.deleteCountdown);

  const engLoveLanguage = useEngagementStore((state) => state.loveLanguage);
  const engCountdowns = useEngagementStore((state) => state.countdowns);
  const hydrateEngagement = useEngagementStore((state) => state.hydrate);
  const syncEngagementProfile = useEngagementStore(
    (state) => state.syncFromProfile
  );
  const updateEngagementLoveLanguage = useEngagementStore(
    (state) => state.updateLoveLanguage
  );
  const addEngagementCountdown = useEngagementStore(
    (state) => state.addCountdown
  );
  const deleteEngagementCountdown = useEngagementStore(
    (state) => state.deleteCountdown
  );

  const loadSettingsUser = useCallback(() => {
    getBiometricLockEnabled().then(setBiometricEnabled).catch(() => {});
    getScreenshotBlockEnabled().then(setScreenshotBlocked).catch(() => {});
    hasAppPin().then(setPinEnabled).catch(() => {});

    SecureStore.getItemAsync('couple_app_user').then((stored) => {
      if (stored) {
        try {
          const u = JSON.parse(stored);
          setCurrentUser(u);
          setName(u.name || '');
          setHomeCity(u.home_city || '');
          if (u.avatar_url) {
            setAvatarUrl(u.avatar_url);
          }
          if (u.public_key) {
            setMyPublicKey(u.public_key);
          }
          if (u.reunion_date) {
            setSelectedDate(u.reunion_date.split('T')[0]);
            setReunionDate(u.reunion_date);
          }
          if (u.anniversary_date) {
            setSelectedAnniversaryDate(u.anniversary_date.split('T')[0]);
            setAnniversaryDate(u.anniversary_date);
          }
          if (u.last_seen_together_at) {
            setSelectedLastSeenDate(u.last_seen_together_at.split('T')[0]);
            setLastSeenTogetherAt(u.last_seen_together_at);
          }
          if (u.id && u.id !== 'demo-user-1') {
            hydrateEngagement(u.id, u.partner_id).catch(() => {});
            getOrCreateIdentityKeyPair(u.id)
              .then((pair) => setMyPublicKey(pair.publicKey))
              .catch(() => {});

            apiGetMe(u.id)
              .then((me) => {
                if (me) {
                  setCurrentUser(me);
                  syncEngagementProfile(me);
                  hydrateEngagement(me.id, me.partner_id).catch(() => {});
                  SecureStore.setItemAsync(
                    'couple_app_user',
                    JSON.stringify(me)
                  ).catch(() => {});
                  setName(me.name || '');
                  setHomeCity(me.home_city || '');
                  if (me.avatar_url) {
                    setAvatarUrl(me.avatar_url);
                  }
                  if (me.public_key) {
                    setMyPublicKey(me.public_key);
                  }
                  if (me.reunion_date) {
                    setSelectedDate(me.reunion_date.split('T')[0]);
                    setReunionDate(me.reunion_date);
                  }
                  if (me.anniversary_date) {
                    setSelectedAnniversaryDate(
                      me.anniversary_date.split('T')[0]
                    );
                    setAnniversaryDate(me.anniversary_date);
                  }
                  if (me.last_seen_together_at) {
                    setSelectedLastSeenDate(
                      me.last_seen_together_at.split('T')[0]
                    );
                    setLastSeenTogetherAt(me.last_seen_together_at);
                  }
                }
              })
              .catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    });
  }, [
    setReunionDate,
    setAnniversaryDate,
    setLastSeenTogetherAt,
    hydrateEngagement,
    syncEngagementProfile,
  ]);

  useFocusEffect(
    useCallback(() => {
      loadSettingsUser();
    }, [loadSettingsUser])
  );

  const isDemo = currentUser?.id === 'demo-user-1';
  const activeLoveLanguage = isDemo
    ? demoLoveLanguage
    : engLoveLanguage || currentUser?.love_language || null;
  const partnerLoveLanguage = isDemo
    ? demoPartnerLoveLanguage
    : currentUser?.partner_love_language || null;
  const activeCountdowns = isDemo ? demoCountdowns : engCountdowns;
  const partnerPublicKey = currentUser?.partner_public_key || null;
  const e2eeActive = Boolean(
    currentUser?.partner_id && myPublicKey && partnerPublicKey
  );

  const safetyNumber = useMemo(() => {
    if (!myPublicKey || !partnerPublicKey) return null;
    return computeSafetyNumber(myPublicKey, partnerPublicKey);
  }, [myPublicKey, partnerPublicKey]);

  const pickAvatar = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!res.canceled && res.assets?.[0] && currentUser?.id) {
        setUploadingAvatar(true);
        const fileUri = res.assets[0].uri;
        if (isDemo) {
          setAvatarUrl(fileUri);
          const updated = { ...currentUser, avatar_url: fileUri };
          setCurrentUser(updated);
          await SecureStore.setItemAsync(
            'couple_app_user',
            JSON.stringify(updated)
          );
          showToast('Photo updated', 'success');
          return;
        }
        const uploadedUrl = await apiUploadFile('avatars', fileUri, 'image/jpeg');
        if (uploadedUrl) {
          setAvatarUrl(uploadedUrl);
          await apiUpdateProfile(currentUser.id, { avatar_url: uploadedUrl });
          const updated = { ...currentUser, avatar_url: uploadedUrl };
          setCurrentUser(updated);
          await SecureStore.setItemAsync(
            'couple_app_user',
            JSON.stringify(updated)
          );
          showToast('Photo updated', 'success');
        }
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 4000);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSelectLoveLanguage = async (lang: string) => {
    if (!currentUser?.id) return;
    try {
      if (isDemo) {
        setDemoLoveLanguage(lang);
      } else {
        await updateEngagementLoveLanguage(currentUser.id, lang);
      }
      const updated = { ...currentUser, love_language: lang };
      setCurrentUser(updated);
      await SecureStore.setItemAsync(
        'couple_app_user',
        JSON.stringify(updated)
      ).catch(() => {});
      showToast(`Love language: ${lang}`, 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  const handleAddCountdown = async () => {
    const cleanTitle = countdownTitle.trim();
    if (!cleanTitle || !countdownDateStr || savingCountdown) {
      showToast('Enter a title and choose a date first.', 'info');
      return;
    }
    const targetIso = new Date(`${countdownDateStr}T00:00:00`).toISOString();
    setSavingCountdown(true);
    try {
      if (isDemo) {
        addDemoCountdown({
          title: cleanTitle,
          targetDate: targetIso,
          category: countdownCategory,
        });
      } else if (currentUser?.id) {
        await addEngagementCountdown({
          userId: currentUser.id,
          partnerId: currentUser?.partner_id,
          title: cleanTitle,
          targetDate: targetIso,
          category: countdownCategory,
        });
      }
      setCountdownTitle('');
      setCountdownDateStr('');
      setShowCountdownModal(false);
      showToast('Countdown added', 'success');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setSavingCountdown(false);
    }
  };

  const handleDeleteCountdown = async (id: string) => {
    try {
      if (isDemo) {
        deleteDemoCountdown(id);
      } else {
        await deleteEngagementCountdown(
          id,
          currentUser?.id,
          currentUser?.partner_id
        );
      }
      showToast('Countdown removed', 'info');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !currentUser?.id) return;
    setSaving(true);
    try {
      const isoDate = selectedDate
        ? new Date(`${selectedDate}T00:00:00`).toISOString()
        : null;
      const anniversaryIso = selectedAnniversaryDate
        ? new Date(`${selectedAnniversaryDate}T00:00:00`).toISOString()
        : null;
      const lastSeenIso = selectedLastSeenDate
        ? new Date(`${selectedLastSeenDate}T00:00:00`).toISOString()
        : null;

      if (isDemo) {
        setReunionDate(isoDate || '');
        setAnniversaryDate(anniversaryIso || '');
        setLastSeenTogetherAt(lastSeenIso || '');
        const merged = {
          ...currentUser,
          name: name.trim(),
          home_city: homeCity.trim(),
          reunion_date: isoDate,
          anniversary_date: anniversaryIso,
          last_seen_together_at: lastSeenIso,
        };
        setCurrentUser(merged);
        await SecureStore.setItemAsync(
          'couple_app_user',
          JSON.stringify(merged)
        );
        syncWidgetState({
          myName: merged.name,
          partnerName: merged.partner_name,
          partnerMood: merged.partner_mood,
          partnerCity: merged.partner_home_city,
          partnerTimezone: merged.partner_timezone,
          anniversaryDate: anniversaryIso,
          reunionDate: isoDate,
          isPaired: Boolean(merged.partner_id),
          userId: null,
          partnerId: null,
          supabaseUrl: undefined,
          supabaseAnonKey: undefined,
        });
        showToast('Profile saved', 'success');
        return;
      }

      const updated = await apiUpdateProfile(currentUser.id, {
        name: name.trim(),
        home_city: homeCity.trim(),
        reunion_date: isoDate,
        anniversary_date: anniversaryIso,
        last_seen_together_at: lastSeenIso,
      });
      setReunionDate(isoDate || '');
      setAnniversaryDate(anniversaryIso || '');
      setLastSeenTogetherAt(lastSeenIso || '');
      if (Platform.OS !== 'web') {
        scheduleReunionReminders(isoDate).catch(() => {});
      }
      const merged = { ...currentUser, ...updated };
      const km = computeCityDistanceKm(merged.home_city, merged.partner_home_city);
      setCurrentUser(merged);
      await SecureStore.setItemAsync('couple_app_user', JSON.stringify(merged));
      syncWidgetState({
        myName: merged.name,
        myCity: merged.home_city,
        partnerName: merged.partner_name,
        partnerMood: merged.partner_mood,
        partnerCity: merged.partner_home_city,
        partnerTimezone: merged.partner_timezone,
        distanceText: km ? formatDistanceKm(km) : null,
        anniversaryDate: anniversaryIso,
        reunionDate: isoDate,
        isPaired: Boolean(merged.partner_id),
        userId: merged.id,
        partnerId: merged.partner_id,
        supabaseUrl: SUPABASE_URL,
        supabaseAnonKey: SUPABASE_ANON_KEY,
      });
      showToast('Profile saved', 'success');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setSaving(false);
    }
  };

  const copyPairingCode = async () => {
    if (!currentUser?.pairing_code) return;
    await Clipboard.setStringAsync(currentUser.pairing_code);
    setCopiedCode(true);
    showToast('Pairing code copied', 'info');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleRotateCode = async () => {
    if (!currentUser?.id || isDemo || rotatingCode) return;
    setRotatingCode(true);
    try {
      const { pairing_code, pairing_code_expires_at } =
        await apiRotatePairingCode(currentUser.id);
      const updated = {
        ...currentUser,
        pairing_code,
        pairing_code_expires_at,
      };
      setCurrentUser(updated);
      await SecureStore.setItemAsync('couple_app_user', JSON.stringify(updated));
      showToast('New pairing code generated', 'info');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setRotatingCode(false);
    }
  };

  const handleUnpair = () => {
    if (!currentUser?.id || isDemo || unpairing) return;

    const performUnpair = async () => {
      setUnpairing(true);
      try {
        const updated = await apiUnpair(currentUser.id);
        setCurrentUser(updated);
        await SecureStore.setItemAsync(
          'couple_app_user',
          JSON.stringify(updated)
        );
        showToast('Partner link removed', 'info');
      } catch (e: any) {
        showToast(formatAppError(e), 'error', 4000);
      } finally {
        setUnpairing(false);
      }
    };

    const msg =
      'Disconnect from your current partner and rotate pairing codes? Existing messages stay intact.';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        performUnpair();
      }
      return;
    }

    Alert.alert('Unlink Partner', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unlink', style: 'destructive', onPress: performUnpair },
    ]);
  };

  const handleCopySafety = async () => {
    if (!safetyNumber) return;
    await Clipboard.setStringAsync(safetyNumber);
    setCopiedSafety(true);
    showToast('Safety number copied', 'info');
    setTimeout(() => setCopiedSafety(false), 2000);
  };

  const handleToggleBiometric = async () => {
    if (Platform.OS === 'web') {
      showToast('Biometric lock is available in the mobile app', 'info');
      return;
    }
    if (!biometricEnabled) {
      try {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHardware || !enrolled) {
          Alert.alert(
            'Biometrics Unavailable',
            'Set up Face ID or fingerprint unlock in your device settings first.'
          );
          return;
        }
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Enable Biometric Lock',
          fallbackLabel: 'Use Passcode',
        });
        if (!res.success) return;
        await setBiometricLockEnabled(true);
        setBiometricEnabled(true);
        showToast('Biometric lock enabled', 'success');
      } catch (e: any) {
        showToast(formatAppError(e, 'permission'), 'error', 4000);
      }
    } else {
      await setBiometricLockEnabled(false);
      setBiometricEnabled(false);
      showToast('Biometric lock disabled', 'info');
    }
  };

  const handleToggleScreenshots = async () => {
    if (Platform.OS === 'web') {
      showToast('Screenshot protection is available in the mobile app', 'info');
      return;
    }
    const next = !screenshotBlocked;
    try {
      if (next) {
        await ScreenCapture.preventScreenCaptureAsync();
      } else {
        await ScreenCapture.allowScreenCaptureAsync();
      }
      await setScreenshotBlockEnabled(next);
      setScreenshotBlocked(next);
      showToast(
        next ? 'Screenshots blocked' : 'Screenshots allowed',
        'info'
      );
    } catch (e: any) {
      showToast(formatAppError(e, 'permission'), 'error', 4000);
    }
  };

  const handleSavePin = async () => {
    const clean = pinDraft.replace(/\D/g, '');
    if (clean.length !== 6) {
      showToast('Enter a 6-digit numeric passcode.', 'error');
      return;
    }
    await setAppPin(clean);
    setPinEnabled(true);
    setPinDraft('');
    setShowPinModal(false);
    showToast('6-digit passcode saved', 'success');
  };

  const handleClearPin = async () => {
    await clearAppPin();
    setPinEnabled(false);
    setPinDraft('');
    setShowPinModal(false);
    showToast('Passcode removed', 'info');
  };

  const performSignOut = async () => {
    await supabase.auth.signOut().catch(() => {});
    await SecureStore.deleteItemAsync('couple_app_user');
    clearWidgetState();
    setReunionDate(null);
    setAnniversaryDate(null);
    setLastSeenTogetherAt(null);
    router.replace('/auth' as any);
  };

  const handleLogout = async () => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Sign out of this account?')
      ) {
        await performSignOut();
      }
      return;
    }
    Alert.alert('Sign Out', 'Sign out of this account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: performSignOut,
      },
    ]);
  };

  const safetyGroups = safetyNumber ? safetyNumber.split(' ') : [];

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 44,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Settings</Text>

        {/* Profile Card */}
        <View style={styles.card}>
          <View style={styles.avatarSection}>
            <TouchableOpacity
              onPress={pickAvatar}
              style={styles.avatarBtn}
              activeOpacity={0.8}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar ? (
                <View style={styles.avatarPlaceholder}>
                  <ActivityIndicator color={THEME.colors.ink} />
                </View>
              ) : avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  style={styles.avatarImg}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <User
                    size={30}
                    color={THEME.colors.inkSecondary}
                    strokeWidth={1.7}
                  />
                </View>
              )}
              <View style={styles.cameraBadge}>
                <Camera size={12} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <Text style={styles.avatarHint}>Change photo</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>NAME</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Display name"
              placeholderTextColor={THEME.colors.inkMuted}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>HOME CITY</Text>
            <TextInput
              style={styles.input}
              value={homeCity}
              onChangeText={setHomeCity}
              placeholder="e.g. London, New York, Tokyo"
              placeholderTextColor={THEME.colors.inkMuted}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>TOGETHER SINCE</Text>
            <TouchableOpacity
              style={styles.dateSelector}
              onPress={() => setCalendarTarget('anniversary')}
              activeOpacity={0.75}
            >
              <CalendarDays size={17} color={THEME.colors.inkSecondary} />
              <Text
                style={[
                  styles.dateText,
                  !selectedAnniversaryDate && { color: THEME.colors.inkMuted },
                ]}
              >
                {selectedAnniversaryDate
                  ? selectedAnniversaryDate
                  : 'Select anniversary or start date'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>LAST SAW EACH OTHER</Text>
            <TouchableOpacity
              style={styles.dateSelector}
              onPress={() => setCalendarTarget('last_seen')}
              activeOpacity={0.75}
            >
              <CalendarDays size={17} color={THEME.colors.inkSecondary} />
              <Text
                style={[
                  styles.dateText,
                  !selectedLastSeenDate && { color: THEME.colors.inkMuted },
                ]}
              >
                {selectedLastSeenDate
                  ? selectedLastSeenDate
                  : 'Select last date together'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>REUNION DATE</Text>
            <TouchableOpacity
              style={styles.dateSelector}
              onPress={() => setCalendarTarget('reunion')}
              activeOpacity={0.75}
            >
              <CalendarDays size={17} color={THEME.colors.inkSecondary} />
              <Text
                style={[
                  styles.dateText,
                  !selectedDate && { color: THEME.colors.inkMuted },
                ]}
              >
                {selectedDate ? selectedDate : 'Select reunion date'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.86}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Save size={15} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>Save changes</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Love Language Selector */}
        <View style={styles.pairCard}>
          <View style={styles.loveHeaderRow}>
            <View style={styles.loveTitleWrap}>
              <Heart size={15} color={THEME.colors.brand} fill={THEME.colors.brand} />
              <Text style={styles.loveTitle}>My Love Language</Text>
            </View>
            {partnerLoveLanguage ? (
              <Text style={styles.partnerLoveBadge}>
                {currentUser?.partner_name || 'Partner'}: {partnerLoveLanguage}
              </Text>
            ) : null}
          </View>
          <Text style={styles.loveSub}>
            Helps {currentUser?.partner_name || 'your partner'} love you in the
            ways that feel most personal.
          </Text>
          <View style={styles.loveChipsWrap}>
            {LOVE_LANGUAGES.map((lang) => {
              const active = activeLoveLanguage === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  style={[styles.loveChip, active && styles.loveChipActive]}
                  onPress={() => handleSelectLoveLanguage(lang)}
                  activeOpacity={0.82}
                >
                  <Text
                    style={[
                      styles.loveChipText,
                      active && styles.loveChipTextActive,
                    ]}
                  >
                    {lang}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Shared Countdowns */}
        <View style={styles.pairCard}>
          <View style={styles.loveHeaderRow}>
            <View style={styles.loveTitleWrap}>
              <CalendarDays size={15} color={THEME.colors.brand} />
              <Text style={styles.loveTitle}>Shared Countdowns</Text>
            </View>
            <TouchableOpacity
              style={styles.copyBtn}
              onPress={() => setShowCountdownModal(true)}
              activeOpacity={0.8}
            >
              <Plus size={13} color={THEME.colors.ink} />
              <Text style={styles.copyBtnText}>Add</Text>
            </TouchableOpacity>
          </View>

          {activeCountdowns.length === 0 ? (
            <Text style={styles.loveSub}>
              Add trips, anniversaries, or milestones you are both looking
              forward to.
            </Text>
          ) : (
            <View style={{ gap: 8, marginTop: 6 }}>
              {activeCountdowns.map((cd) => {
                const target = new Date(cd.target_date);
                const daysLeft = Number.isNaN(target.getTime())
                  ? 0
                  : Math.max(0, differenceInDays(target, new Date()));
                return (
                  <View key={cd.id} style={styles.countdownMiniRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.countdownMiniTitle}>{cd.title}</Text>
                      <Text style={styles.countdownMiniMeta}>
                        {cd.category} · {daysLeft}{' '}
                        {daysLeft === 1 ? 'day' : 'days'} ·{' '}
                        {Number.isNaN(target.getTime())
                          ? cd.target_date
                          : format(target, 'MMM d, yyyy')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDeleteCountdown(cd.id)}
                      hitSlop={10}
                      style={{ padding: 6 }}
                    >
                      <Trash2 size={14} color={THEME.colors.inkMuted} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Pairing Code & Connection Card */}
        <View style={styles.pairCard}>
          <View style={styles.pairTopRow}>
            <View>
              <Text style={styles.pairLabel}>PAIRING CODE</Text>
              <Text style={styles.pairCode}>
                {currentUser?.pairing_code || '--------'}
              </Text>
            </View>

            <View style={styles.pairActions}>
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={copyPairingCode}
                activeOpacity={0.75}
              >
                {copiedCode ? (
                  <>
                    <Check size={13} color={THEME.colors.ink} />
                    <Text style={styles.copyBtnText}>Copied</Text>
                  </>
                ) : (
                  <>
                    <Copy size={13} color={THEME.colors.ink} />
                    <Text style={styles.copyBtnText}>Copy</Text>
                  </>
                )}
              </TouchableOpacity>

              {!currentUser?.partner_id && !isDemo ? (
                <TouchableOpacity
                  style={styles.copyBtn}
                  onPress={handleRotateCode}
                  disabled={rotatingCode}
                  activeOpacity={0.75}
                >
                  {rotatingCode ? (
                    <ActivityIndicator size="small" color={THEME.colors.ink} />
                  ) : (
                    <>
                      <RefreshCw size={13} color={THEME.colors.ink} />
                      <Text style={styles.copyBtnText}>Rotate</Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {currentUser?.link_broken ? (
            <View style={styles.brokenBanner}>
              <AlertTriangle size={15} color={THEME.colors.danger} />
              <Text style={styles.brokenText}>
                Partner is linked to another account. Reset to generate a fresh
                pairing code.
              </Text>
              <TouchableOpacity
                onPress={handleUnpair}
                disabled={unpairing}
                style={styles.resetLinkBtn}
              >
                <Text style={styles.resetLinkText}>Reset</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {currentUser?.partner_id ? (
            <View style={styles.pairedFooterRow}>
              <View style={styles.pairedRow}>
                <View style={styles.pairedDot} />
                <Text style={styles.pairedStatus}>
                  Connected with {currentUser.partner_name || 'your partner'}
                </Text>
              </View>
              {!isDemo ? (
                <TouchableOpacity
                  style={styles.unlinkBtn}
                  onPress={handleUnpair}
                  disabled={unpairing}
                  activeOpacity={0.75}
                >
                  {unpairing ? (
                    <ActivityIndicator size="small" color={THEME.colors.danger} />
                  ) : (
                    <>
                      <Unlink size={12} color={THEME.colors.danger} />
                      <Text style={styles.unlinkBtnText}>Unlink</Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <TouchableOpacity
              style={styles.linkNowBtn}
              onPress={() =>
                router.push({ pathname: '/auth' as any, params: { step: 'pair' } })
              }
              activeOpacity={0.8}
            >
              <Link2 size={15} color={THEME.colors.ink} />
              <Text style={styles.linkNowText}>Pair with your partner</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Security & Privacy Card */}
        <View style={styles.securityCard}>
          <Text style={styles.cardEyebrow}>SECURITY & PRIVACY</Text>

          <TouchableOpacity
            style={[styles.secRow, styles.secRowBorder]}
            onPress={() => setShowSafetyModal(true)}
            activeOpacity={0.75}
          >
            <View style={styles.secRowLeft}>
              <View
                style={[
                  styles.secIconBox,
                  e2eeActive && { backgroundColor: THEME.colors.accentSoft },
                ]}
              >
                <Lock
                  size={16}
                  color={
                    e2eeActive
                      ? THEME.colors.brand
                      : THEME.colors.inkSecondary
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>End-to-end encryption</Text>
                <Text style={styles.secRowSub}>
                  {e2eeActive
                    ? 'X25519 · XSalsa20-Poly1305 active'
                    : currentUser?.partner_id
                      ? 'Pending partner key exchange'
                      : 'Activates once linked with partner'}
                </Text>
              </View>
            </View>
            <ChevronRight size={17} color={THEME.colors.inkMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secRow, styles.secRowBorder]}
            onPress={handleToggleBiometric}
            activeOpacity={0.8}
          >
            <View style={styles.secRowLeft}>
              <View style={styles.secIconBox}>
                <ShieldCheck size={16} color={THEME.colors.inkSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>Biometric app lock</Text>
                <Text style={styles.secRowSub}>
                  Require Face ID or fingerprint on launch
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.switchTrack,
                biometricEnabled && styles.switchTrackOn,
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  biometricEnabled && styles.switchThumbOn,
                ]}
              />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secRow, styles.secRowBorder]}
            onPress={handleToggleScreenshots}
            activeOpacity={0.8}
          >
            <View style={styles.secRowLeft}>
              <View style={styles.secIconBox}>
                <EyeOff size={16} color={THEME.colors.inkSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>Block screenshots</Text>
                <Text style={styles.secRowSub}>
                  Prevent screen captures and app switcher previews
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.switchTrack,
                screenshotBlocked && styles.switchTrackOn,
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  screenshotBlocked && styles.switchThumbOn,
                ]}
              />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secRow, styles.secRowBorder]}
            onPress={() => setShowPinModal(true)}
            activeOpacity={0.8}
          >
            <View style={styles.secRowLeft}>
              <View style={styles.secIconBox}>
                <Lock size={16} color={THEME.colors.inkSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>App passcode (6-digit PIN)</Text>
                <Text style={styles.secRowSub}>
                  {pinEnabled
                    ? 'Active as fallback unlock on this device'
                    : 'Add a backup PIN beside biometric unlock'}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.switchTrack,
                pinEnabled && styles.switchTrackOn,
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  pinEnabled && styles.switchThumbOn,
                ]}
              />
            </View>
          </TouchableOpacity>

          <View style={[styles.secRow, styles.secRowBorder]}>
            <View style={styles.secRowLeft}>
              <View style={styles.secIconBox}>
                <Bell size={16} color={THEME.colors.inkSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>Push notifications</Text>
                <Text style={styles.secRowSub}>
                  {Platform.OS === 'web'
                    ? 'Active on iOS and Android builds'
                    : 'Heartbeats, moments, messages & letters'}
                </Text>
              </View>
            </View>
            {Platform.OS !== 'web' ? (
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={async () => {
                  const res = await sendSelfTestNotification(currentUser?.id);
                  showToast(res.detail, res.ok ? 'success' : 'error', 3600);
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.copyBtnText}>Test</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.secRow}>
            <View style={styles.secRowLeft}>
              <View style={styles.secIconBox}>
                <RefreshCw size={16} color={THEME.colors.inkSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.secRowTitle}>Home screen widgets</Text>
                <Text style={styles.secRowSub}>
                  {Platform.OS === 'web'
                    ? 'Available on Android and iPhone builds'
                    : 'Days Together, Moments & Compact auto-sync'}
                </Text>
              </View>
            </View>
            {Platform.OS !== 'web' ? (
              <TouchableOpacity
                style={styles.copyBtn}
                onPress={() => {
                  refreshWidgetsNow();
                  showToast('Widgets refreshed', 'info');
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.copyBtnText}>Refresh</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Legal & Privacy */}
        <View style={styles.legalCard}>
          <TouchableOpacity
            style={[styles.legalRow, styles.legalRowBorder]}
            onPress={() => router.push('/whats-new' as any)}
            activeOpacity={0.7}
          >
            <View style={styles.legalRowLeft}>
              <Bell size={17} color={THEME.colors.brand} />
              <Text style={styles.legalRowText}>What's New</Text>
            </View>
            <ChevronRight size={17} color={THEME.colors.inkMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.legalRow, styles.legalRowBorder]}
            onPress={() => router.push('/privacy' as any)}
            activeOpacity={0.7}
          >
            <View style={styles.legalRowLeft}>
              <ShieldCheck size={17} color={THEME.colors.inkSecondary} />
              <Text style={styles.legalRowText}>Privacy Policy</Text>
            </View>
            <ChevronRight size={17} color={THEME.colors.inkMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.legalRow}
            onPress={() => router.push('/terms' as any)}
            activeOpacity={0.7}
          >
            <View style={styles.legalRowLeft}>
              <FileText size={17} color={THEME.colors.inkSecondary} />
              <Text style={styles.legalRowText}>Terms & Conditions</Text>
            </View>
            <ChevronRight size={17} color={THEME.colors.inkMuted} />
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          activeOpacity={0.75}
        >
          <LogOut size={15} color={THEME.colors.danger} />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Add Countdown Modal */}
      <Modal
        visible={showCountdownModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCountdownModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.calendarCard}>
            <View style={styles.safetyHeader}>
              <Text style={styles.safetyTitle}>New Countdown</Text>
              <TouchableOpacity
                onPress={() => setShowCountdownModal(false)}
                style={styles.safetyCloseBtn}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { marginBottom: 10 }]}
              placeholder="e.g. Weekend trip together"
              placeholderTextColor={THEME.colors.inkMuted}
              value={countdownTitle}
              onChangeText={setCountdownTitle}
            />

            <View style={styles.loveChipsWrap}>
              {(['Trip', 'Anniversary', 'Reunion', 'Milestone'] as const).map(
                (cat) => {
                  const active = countdownCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setCountdownCategory(cat)}
                      style={[styles.loveChip, active && styles.loveChipActive]}
                    >
                      <Text
                        style={[
                          styles.loveChipText,
                          active && styles.loveChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                }
              )}
            </View>

            <Calendar
              minDate={format(new Date(), 'yyyy-MM-dd')}
              onDayPress={(day: any) => setCountdownDateStr(day.dateString)}
              markedDates={
                countdownDateStr
                  ? {
                      [countdownDateStr]: {
                        selected: true,
                        selectedColor: THEME.colors.brand,
                      },
                    }
                  : {}
              }
              theme={{
                backgroundColor: THEME.colors.surface,
                calendarBackground: THEME.colors.surface,
                todayTextColor: THEME.colors.accent,
                arrowColor: THEME.colors.ink,
                dayTextColor: THEME.colors.ink,
                monthTextColor: THEME.colors.ink,
              }}
            />

            <TouchableOpacity
              style={[
                styles.safetyCopyBtn,
                { marginTop: 12 },
                (!countdownTitle.trim() || !countdownDateStr || savingCountdown) && {
                  opacity: 0.5,
                },
              ]}
              onPress={handleAddCountdown}
              disabled={
                !countdownTitle.trim() || !countdownDateStr || savingCountdown
              }
              activeOpacity={0.85}
            >
              <Text style={styles.safetyCopyText}>
                {savingCountdown ? 'Saving...' : 'Save countdown'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Safety Number Modal */}
      <Modal
        visible={showSafetyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSafetyModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.safetyCard}>
            <View style={styles.safetyHeader}>
              <View style={styles.safetyHeaderLeft}>
                <Lock size={16} color={THEME.colors.brand} />
                <Text style={styles.safetyTitle}>Safety Number</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowSafetyModal(false)}
                style={styles.safetyCloseBtn}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            {safetyNumber ? (
              <>
                <Text style={styles.safetyDesc}>
                  Compare these digits with{' '}
                  {currentUser?.partner_name || 'your partner'} in person or on
                  a voice call to confirm your X25519 keys match.
                </Text>

                <View style={styles.safetyGrid}>
                  {safetyGroups.map((group, idx) => (
                    <View key={idx} style={styles.safetyCell}>
                      <Text style={styles.safetyDigits}>{group}</Text>
                    </View>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.safetyCopyBtn}
                  onPress={handleCopySafety}
                  activeOpacity={0.8}
                >
                  {copiedSafety ? (
                    <>
                      <Check size={14} color="#FFFFFF" />
                      <Text style={styles.safetyCopyText}>Copied</Text>
                    </>
                  ) : (
                    <>
                      <Copy size={14} color="#FFFFFF" />
                      <Text style={styles.safetyCopyText}>Copy fingerprint</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.safetyDesc}>
                Both partners must sign in and open Boundless at least once so
                devices can exchange public X25519 keys and compute your shared
                Safety Number.
              </Text>
            )}
          </View>
        </View>
      </Modal>

      {/* 6-Digit PIN Setup Modal */}
      <Modal
        visible={showPinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPinModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.safetyCard}>
            <View style={styles.safetyHeader}>
              <View style={styles.safetyHeaderLeft}>
                <Lock size={16} color={THEME.colors.brand} />
                <Text style={styles.safetyTitle}>App Passcode</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowPinModal(false)}
                style={styles.safetyCloseBtn}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            <Text style={styles.safetyDesc}>
              Set a 6-digit passcode stored locally on your device to unlock
              Boundless when returning from the background.
            </Text>

            <TextInput
              style={[styles.input, { textAlign: 'center', letterSpacing: 6, marginBottom: 16 }]}
              value={pinDraft}
              onChangeText={(v) => setPinDraft(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              secureTextEntry
              placeholder="000000"
              placeholderTextColor={THEME.colors.inkMuted}
              maxLength={6}
            />

            <TouchableOpacity
              style={styles.safetyCopyBtn}
              onPress={handleSavePin}
              activeOpacity={0.85}
            >
              <Text style={styles.safetyCopyText}>Save 6-digit passcode</Text>
            </TouchableOpacity>

            {pinEnabled ? (
              <TouchableOpacity
                style={[styles.clearDateBtn, { marginTop: 10, alignItems: 'center' }]}
                onPress={handleClearPin}
              >
                <Text style={styles.clearDateText}>Remove passcode</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Calendar Modal */}
      <Modal
        visible={calendarTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.calendarCard}>
            <Text style={styles.calendarTitle}>
              {calendarTarget === 'anniversary'
                ? 'Select Together Since Date'
                : calendarTarget === 'last_seen'
                  ? 'Select Last Date Together'
                  : 'Select Reunion Date'}
            </Text>
            <Calendar
              onDayPress={(day: any) => {
                const iso = new Date(`${day.dateString}T00:00:00`).toISOString();
                if (calendarTarget === 'anniversary') {
                  setSelectedAnniversaryDate(day.dateString);
                  setAnniversaryDate(iso);
                } else if (calendarTarget === 'last_seen') {
                  setSelectedLastSeenDate(day.dateString);
                  setLastSeenTogetherAt(iso);
                } else {
                  setSelectedDate(day.dateString);
                  setReunionDate(iso);
                }
                setCalendarTarget(null);
              }}
              markedDates={
                (calendarTarget === 'anniversary'
                  ? selectedAnniversaryDate
                  : calendarTarget === 'last_seen'
                    ? selectedLastSeenDate
                    : selectedDate)
                  ? {
                      [calendarTarget === 'anniversary'
                        ? selectedAnniversaryDate
                        : calendarTarget === 'last_seen'
                          ? selectedLastSeenDate
                          : selectedDate]: {
                        selected: true,
                        selectedColor: THEME.colors.brand,
                      },
                    }
                  : {}
              }
              theme={{
                backgroundColor: THEME.colors.surface,
                calendarBackground: THEME.colors.surface,
                todayTextColor: THEME.colors.accent,
                arrowColor: THEME.colors.ink,
                dayTextColor: THEME.colors.ink,
                monthTextColor: THEME.colors.ink,
              }}
            />
            <View style={styles.calendarActions}>
              {(calendarTarget === 'anniversary'
                ? selectedAnniversaryDate
                : calendarTarget === 'last_seen'
                  ? selectedLastSeenDate
                  : selectedDate) ? (
                <TouchableOpacity
                  style={styles.clearDateBtn}
                  onPress={() => {
                    if (calendarTarget === 'anniversary') {
                      setSelectedAnniversaryDate('');
                      setAnniversaryDate('');
                    } else if (calendarTarget === 'last_seen') {
                      setSelectedLastSeenDate('');
                      setLastSeenTogetherAt('');
                    } else {
                      setSelectedDate('');
                      setReunionDate('');
                    }
                    setCalendarTarget(null);
                  }}
                >
                  <Text style={styles.clearDateText}>Clear date</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.cancelCalendarBtn}
                onPress={() => setCalendarTarget(null)}
              >
                <Text style={styles.cancelCalendarText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 27,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 16,
    letterSpacing: -0.4,
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 20,
    ...THEME.shadow.card,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarBtn: {
    position: 'relative',
  },
  avatarImg: {
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  avatarPlaceholder: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: THEME.colors.brand,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: THEME.colors.surface,
  },
  avatarHint: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    marginTop: 7,
    fontWeight: '500',
  },
  inputGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 0.9,
    marginBottom: 6,
  },
  input: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: THEME.colors.ink,
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  dateText: {
    fontSize: 14.5,
    color: THEME.colors.ink,
    marginLeft: 10,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
    marginTop: 6,
    gap: 7,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14.5,
  },
  pairCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    marginTop: 14,
    ...THEME.shadow.card,
  },
  pairTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pairLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1,
  },
  pairCode: {
    fontFamily: THEME.fonts.mono,
    fontSize: 19,
    fontWeight: '700',
    color: THEME.colors.ink,
    letterSpacing: 2,
    marginTop: 3,
  },
  pairActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  brokenBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.dangerSoft,
    borderWidth: 1,
    borderColor: '#E8CDCD',
    borderRadius: THEME.radii.control,
    padding: 10,
    marginTop: 12,
  },
  brokenText: {
    flex: 1,
    fontSize: 12,
    color: THEME.colors.danger,
    lineHeight: 16,
  },
  resetLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: '#E8CDCD',
  },
  resetLinkText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.danger,
  },
  pairedFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  pairedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pairedDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: THEME.colors.success,
  },
  pairedStatus: {
    fontSize: 12.5,
    color: THEME.colors.success,
    fontWeight: '600',
  },
  unlinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME.radii.pill,
    borderWidth: 1,
    borderColor: '#E8CDCD',
    backgroundColor: THEME.colors.surface,
  },
  unlinkBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.danger,
  },
  linkNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
    paddingVertical: 10,
    marginTop: 12,
  },
  linkNowText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
  },

  /* Security & Privacy Card */
  securityCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    marginTop: 14,
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  cardEyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  secRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 10,
  },
  secRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  secRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  secIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secRowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  secRowSub: {
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
    marginTop: 1,
  },
  switchTrack: {
    width: 40,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.colors.borderStrong,
    padding: 2,
    justifyContent: 'center',
  },
  switchTrackOn: {
    backgroundColor: THEME.colors.brand,
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  switchThumbOn: {
    alignSelf: 'flex-end',
  },

  legalCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    marginTop: 14,
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  legalRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  legalRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legalRowText: {
    fontSize: 14.5,
    fontWeight: '500',
    color: THEME.colors.ink,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: '#E8CDCD',
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
    marginTop: 16,
    gap: 6,
  },
  logoutText: {
    color: THEME.colors.danger,
    fontWeight: '600',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 19, 0.35)',
    justifyContent: 'center',
    padding: 20,
  },
  safetyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 20,
    ...THEME.shadow.elevated,
  },
  safetyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  safetyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  safetyTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  safetyCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safetyDesc: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    lineHeight: 19,
    marginBottom: 16,
  },
  safetyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 18,
  },
  safetyCell: {
    width: '31%',
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingVertical: 11,
    alignItems: 'center',
  },
  safetyDigits: {
    fontFamily: THEME.fonts.mono,
    fontSize: 15,
    fontWeight: '700',
    color: THEME.colors.ink,
    letterSpacing: 1.5,
  },
  safetyCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 12,
  },
  safetyCopyText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  calendarCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    ...THEME.shadow.elevated,
  },
  calendarTitle: {
    fontSize: 16.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 12,
    textAlign: 'center',
  },
  calendarActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
  },
  clearDateBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.dangerSoft,
  },
  clearDateText: {
    color: THEME.colors.danger,
    fontWeight: '600',
    fontSize: 13,
  },
  cancelCalendarBtn: {
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  cancelCalendarText: {
    color: THEME.colors.ink,
    fontWeight: '600',
    fontSize: 13,
  },
  loveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  loveTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  loveTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  partnerLoveBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  loveSub: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 18,
    marginBottom: 10,
  },
  loveChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 6,
  },
  loveChip: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  loveChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  loveChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME.colors.ink,
  },
  loveChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  countdownMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 11,
  },
  countdownMiniTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  countdownMiniMeta: {
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
});
