import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../../utils/storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Mail,
  Trash2,
  Lock,
  Bookmark,
  CalendarDays,
  Clock,
  X,
} from 'lucide-react-native';
import {
  formatDistanceToNow,
  format,
  differenceInCalendarDays,
} from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { Calendar } from 'react-native-calendars';
import { LinearGradient } from 'expo-linear-gradient';
import {
  apiGetMe,
  apiGetLoveJarNotes,
  apiSendLoveJarNote,
  apiOpenLoveJarNote,
  apiTogglePinLoveJarNote,
  apiDeleteLoveJarNote,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { THEME } from '../../constants/theme';
import { stripEmojis } from '../../utils/demoUser';
import { useDemoStore } from '../../stores/useDemoStore';
import { showToast } from '../../components/ui/Toast';

const CATEGORIES = [
  'Anytime',
  'When you miss me',
  'On a hard day',
  'Worth celebrating',
  'A promise',
];

export default function LettersScreen({ embedded = false }: { embedded?: boolean }) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [me, setMe] = useState<any>(null);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [isSealed, setIsSealed] = useState(true);
  const [unlockDateStr, setUnlockDateStr] = useState('');
  const [showUnlockCalendar, setShowUnlockCalendar] = useState(false);
  const [tab, setTab] = useState<'received' | 'write'>('received');
  const [sending, setSending] = useState(false);
  const [localOpenedIds, setLocalOpenedIds] = useState<Record<string, boolean>>({});
  const [localPinnedMap, setLocalPinnedMap] = useState<Record<string, boolean>>({});
  const [openingNoteId, setOpeningNoteId] = useState<string | null>(null);
  const sealAnim = useRef(new Animated.Value(0)).current;

  const demoNotes = useDemoStore((state) => state.notes);
  const addDemoNote = useDemoStore((state) => state.addNote);
  const openDemoNote = useDemoStore((state) => state.openNote);
  const toggleDemoPinNote = useDemoStore((state) => state.togglePinNote);
  const deleteDemoNote = useDemoStore((state) => state.deleteNote);

  const loadUser = useCallback(() => {
    SecureStore.getItemAsync('couple_app_user').then((s) => {
      if (s) {
        try {
          const u = JSON.parse(s);
          setCurrentUser(u);
          setMe(u);
          if (u.id !== 'demo-user-1') {
            apiGetMe(u.id).then(setMe).catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUser();
    }, [loadUser])
  );

  const isDemo = currentUser?.id === 'demo-user-1';

  const {
    data: serverNotes = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['loveJar', currentUser?.id],
    queryFn: () =>
      currentUser?.id ? apiGetLoveJarNotes(currentUser.id) : [],
    enabled: !!currentUser?.id && !isDemo,
    refetchInterval: 8000,
  });

  const notes = isDemo ? demoNotes : serverNotes;

  const handleSendNote = async () => {
    if (!note.trim()) {
      showToast('Write a thoughtful note before saving.', 'info');
      return;
    }
    if (!currentUser?.id || !me?.partner_id) {
      showToast('Connect with your partner to send a letter.', 'info');
      return;
    }

    const unlockIso =
      isSealed && unlockDateStr
        ? new Date(`${unlockDateStr}T00:00:00`).toISOString()
        : null;

    setSending(true);
    try {
      if (isDemo) {
        addDemoNote({
          id: `demo-note-${Date.now()}`,
          sender_id: currentUser.id,
          receiver_id: me.partner_id,
          category,
          is_sealed: isSealed,
          opened_at: null,
          unlock_at: unlockIso,
          is_pinned: false,
          content: note.trim(),
          created_at: new Date().toISOString(),
        });
        setNote('');
        setUnlockDateStr('');
        setTab('received');
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
        showToast(
          unlockIso
            ? 'Time-locked envelope sealed'
            : isSealed
              ? 'Envelope sealed'
              : 'Letter saved',
          'success'
        );
        return;
      }

      await apiSendLoveJarNote(
        currentUser.id,
        me.partner_id,
        note.trim(),
        category,
        isSealed,
        me?.partner_public_key,
        unlockIso
      );
      setNote('');
      setUnlockDateStr('');
      setTab('received');
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      showToast(
        unlockIso
          ? 'Time-locked envelope sealed'
          : isSealed
            ? 'Envelope sealed'
            : 'Letter saved',
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['loveJar'] });
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setSending(false);
    }
  };

  const handleUnwrapNote = async (noteId: string) => {
    if (openingNoteId === noteId) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setOpeningNoteId(noteId);
    sealAnim.setValue(0);
    Animated.timing(sealAnim, {
      toValue: 1,
      duration: 360,
      useNativeDriver: Platform.OS !== 'web',
    }).start(async () => {
      setOpeningNoteId(null);
      sealAnim.setValue(0);
      setLocalOpenedIds((prev) => ({ ...prev, [noteId]: true }));
      if (isDemo || String(noteId).startsWith('demo-')) {
        openDemoNote(noteId);
        return;
      }
      try {
        await apiOpenLoveJarNote(noteId);
        refetch();
      } catch {
        // revealed locally
      }
    });
  };

  const handleTogglePin = async (noteItem: any) => {
    const currentPinned =
      noteItem.id in localPinnedMap
        ? localPinnedMap[noteItem.id]
        : Boolean(noteItem.is_pinned);
    const nextPinned = !currentPinned;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setLocalPinnedMap((prev) => ({ ...prev, [noteItem.id]: nextPinned }));
    showToast(
      nextPinned ? 'Pinned to Yearbook' : 'Removed from Yearbook',
      'info'
    );
    if (isDemo || String(noteItem.id).startsWith('demo-')) {
      toggleDemoPinNote(noteItem.id);
      return;
    }
    apiTogglePinLoveJarNote(noteItem.id, nextPinned).catch((e) =>
      showToast(formatAppError(e), 'error', 3600)
    );
  };

  const handleDeleteNote = (noteId: string) => {
    const performDelete = async () => {
      if (isDemo || String(noteId).startsWith('demo-')) {
        deleteDemoNote(noteId);
        showToast('Letter removed', 'info');
        return;
      }
      try {
        await apiDeleteLoveJarNote(noteId);
        refetch();
        showToast('Letter removed', 'info');
      } catch (e: any) {
        showToast(formatAppError(e), 'error', 4000);
      }
    };

    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Remove this letter permanently?')
      ) {
        performDelete();
      }
      return;
    }

    Alert.alert('Remove Letter', 'Remove this letter permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: performDelete },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={{ flex: 1, paddingTop: embedded ? 0 : insets.top + 14 }}>
        {/* Left-aligned Editorial Header (hidden when embedded in Memories) */}
        {!embedded ? (
          <View style={styles.header}>
            <Text style={styles.title}>Letters</Text>
            <Text style={styles.subtitle}>
              Private notes and sealed envelopes
            </Text>
          </View>
        ) : null}

        {/* Crisp Segmented Control */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              tab === 'received' && styles.segmentBtnActive,
            ]}
            onPress={() => setTab('received')}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.segmentText,
                tab === 'received' && styles.segmentTextActive,
              ]}
            >
              Received ({notes.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              tab === 'write' && styles.segmentBtnActive,
            ]}
            onPress={() => setTab('write')}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.segmentText,
                tab === 'write' && styles.segmentTextActive,
              ]}
            >
              Compose
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'received' ? (
          <ScrollView
            contentContainerStyle={styles.notesContainer}
            showsVerticalScrollIndicator={false}
          >
            {isLoading && !isDemo ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={THEME.colors.ink} />
              </View>
            ) : notes.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconBox}>
                  <Mail size={20} color={THEME.colors.inkSecondary} strokeWidth={1.75} />
                </View>
                <Text style={styles.emptyTitle}>No letters yet</Text>
                <Text style={styles.emptySubtitle}>
                  Notes you send each other will appear here.
                </Text>
                <TouchableOpacity
                  style={styles.emptyBtn}
                  onPress={() => setTab('write')}
                  activeOpacity={0.85}
                >
                  <Text style={styles.emptyBtnText}>Write a letter</Text>
                </TouchableOpacity>
              </View>
            ) : (
              notes.map((n: any) => {
                const unlockDate = n.unlock_at ? new Date(n.unlock_at) : null;
                const isTimeLocked = Boolean(
                  unlockDate &&
                    !Number.isNaN(unlockDate.getTime()) &&
                    unlockDate.getTime() > Date.now()
                );
                const isSealedEnvelope = Boolean(
                  n.is_sealed && !n.opened_at && !localOpenedIds[n.id]
                );
                const cleanCategory = stripEmojis(n.category) || 'Anytime';
                const isPinned =
                  n.id in localPinnedMap
                    ? localPinnedMap[n.id]
                    : Boolean(n.is_pinned);
                const isBreaking = openingNoteId === n.id;

                if (isTimeLocked && unlockDate) {
                  const daysLeft = Math.max(
                    1,
                    differenceInCalendarDays(unlockDate, new Date())
                  );
                  return (
                    <TouchableOpacity
                      key={n.id}
                      style={styles.timeLockedCard}
                      onPress={() =>
                        showToast(
                          `Unlocks on ${format(unlockDate, 'MMM d, yyyy')}`,
                          'info'
                        )
                      }
                      activeOpacity={0.84}
                    >
                      <View style={styles.timeLockedIconBox}>
                        <Lock
                          size={17}
                          color={THEME.colors.brand}
                          strokeWidth={1.85}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sealedEyebrow}>
                          TIME-LOCKED ENVELOPE
                        </Text>
                        <Text style={styles.sealedTitle}>{cleanCategory}</Text>
                        <Text style={styles.timeLockedSub}>
                          Unlocks in {daysLeft}{' '}
                          {daysLeft === 1 ? 'day' : 'days'} ·{' '}
                          {format(unlockDate, 'MMM d, yyyy')}
                        </Text>
                      </View>
                      <View style={styles.lockedPill}>
                        <Clock size={12} color={THEME.colors.inkSecondary} />
                        <Text style={styles.lockedPillText}>Locked</Text>
                      </View>
                    </TouchableOpacity>
                  );
                }

                if (isSealedEnvelope) {
                  const sealScale = sealAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.32],
                  });
                  const sealFade = sealAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0],
                  });
                  return (
                    <TouchableOpacity
                      key={n.id}
                      onPress={() => handleUnwrapNote(n.id)}
                      activeOpacity={0.86}
                      style={styles.sealedCardWrap}
                    >
                      <LinearGradient
                        colors={THEME.gradients.parchment}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.sealedCardInner}
                      >
                        <Animated.View
                          style={[
                            styles.waxSealOuter,
                            isBreaking && {
                              transform: [{ scale: sealScale }],
                              opacity: sealFade,
                            },
                          ]}
                        >
                          <View style={styles.waxSealBox}>
                            <Mail
                              size={16}
                              color="#FFFFFF"
                              strokeWidth={1.85}
                            />
                          </View>
                        </Animated.View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sealedEyebrow}>SEALED FOR YOU</Text>
                          <Text style={styles.sealedTitle}>{cleanCategory}</Text>
                          <Text style={styles.sealedTime}>
                            {formatDistanceToNow(new Date(n.created_at), {
                              addSuffix: true,
                            })}
                          </Text>
                        </View>
                        <View style={styles.openPill}>
                          <Text style={styles.openPillText}>
                            {isBreaking ? 'Opening...' : 'Break seal'}
                          </Text>
                        </View>
                      </LinearGradient>
                    </TouchableOpacity>
                  );
                }

                return (
                  <View key={n.id} style={styles.letterCard}>
                    <View style={styles.letterTopRow}>
                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeText}>
                          {cleanCategory}
                        </Text>
                      </View>
                      <View style={styles.letterActions}>
                        <TouchableOpacity
                          onPress={() => handleTogglePin(n)}
                          style={styles.deleteBtn}
                          hitSlop={10}
                          accessibilityLabel="Pin letter to Yearbook"
                        >
                          <Bookmark
                            size={15}
                            color={
                              isPinned
                                ? THEME.colors.brand
                                : THEME.colors.inkMuted
                            }
                            fill={
                              isPinned ? THEME.colors.brand : 'transparent'
                            }
                            strokeWidth={1.85}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteNote(n.id)}
                          style={styles.deleteBtn}
                          hitSlop={10}
                        >
                          <Trash2
                            size={15}
                            color={THEME.colors.inkMuted}
                            strokeWidth={1.8}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <Text style={styles.letterBody}>{n.content}</Text>

                    <View style={styles.letterFlourish}>
                      <View style={styles.letterFlourishLine} />
                      <Text style={styles.letterFlourishMark}>with love</Text>
                      <View style={styles.letterFlourishLine} />
                    </View>

                    <View style={styles.letterFooterRow}>
                      <Text style={styles.letterTime}>
                        {formatDistanceToNow(new Date(n.created_at), {
                          addSuffix: true,
                        })}
                      </Text>
                      {isPinned ? (
                        <Text style={styles.pinnedTag}>In Yearbook</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={styles.writeContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.writeCard}>
              <Text style={styles.sectionEyebrow}>OCCASION</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.occasionScroll}
              >
                {CATEGORIES.map((c) => {
                  const selected = category === c;
                  return (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.occasionChip,
                        selected && styles.occasionChipActive,
                      ]}
                      onPress={() => setCategory(c)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.occasionChipText,
                          selected && styles.occasionChipTextActive,
                        ]}
                      >
                        {c}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.sectionEyebrow, { marginTop: 18 }]}>
                NOTE FOR {(me?.partner_name || 'PARTNER').toUpperCase()}
              </Text>
              <TextInput
                style={styles.writeInput}
                placeholder="Write something thoughtful for them to keep..."
                placeholderTextColor={THEME.colors.inkMuted}
                value={note}
                onChangeText={(t) => setNote(t.slice(0, 500))}
                multiline
                maxLength={500}
              />
              <Text style={styles.charCount}>{note.length} / 500</Text>

              <TouchableOpacity
                style={styles.sealRow}
                onPress={() => setIsSealed((prev) => !prev)}
                activeOpacity={0.85}
              >
                <View style={styles.sealLeft}>
                  <Mail
                    size={16}
                    color={
                      isSealed ? THEME.colors.ink : THEME.colors.inkSecondary
                    }
                    strokeWidth={1.85}
                  />
                  <View>
                    <Text style={styles.sealTitle}>Seal as an envelope</Text>
                    <Text style={styles.sealHint}>
                      Requires a tap to unwrap when received
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.switchTrack,
                    isSealed && styles.switchTrackOn,
                  ]}
                >
                  <View
                    style={[
                      styles.switchThumb,
                      isSealed && styles.switchThumbOn,
                    ]}
                  />
                </View>
              </TouchableOpacity>

              {isSealed ? (
                <TouchableOpacity
                  style={styles.unlockDateRow}
                  onPress={() => setShowUnlockCalendar(true)}
                  activeOpacity={0.85}
                >
                  <View style={styles.sealLeft}>
                    <CalendarDays
                      size={16}
                      color={
                        unlockDateStr
                          ? THEME.colors.brand
                          : THEME.colors.inkSecondary
                      }
                      strokeWidth={1.85}
                    />
                    <View>
                      <Text style={styles.sealTitle}>
                        {unlockDateStr
                          ? `Unlocks on ${format(new Date(`${unlockDateStr}T00:00:00`), 'MMM d, yyyy')}`
                          : 'Lock until a future date (optional)'}
                      </Text>
                      <Text style={styles.sealHint}>
                        Envelope stays sealed until the chosen morning
                      </Text>
                    </View>
                  </View>
                  {unlockDateStr ? (
                    <TouchableOpacity
                      onPress={() => setUnlockDateStr('')}
                      hitSlop={10}
                    >
                      <X size={15} color={THEME.colors.inkMuted} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  (!note.trim() || sending) && { opacity: 0.5 },
                ]}
                onPress={handleSendNote}
                disabled={sending || !note.trim()}
                activeOpacity={0.86}
              >
                {sending ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={15} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      {isSealed ? 'Seal envelope' : 'Save letter'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </View>

      <Modal
        visible={showUnlockCalendar}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUnlockCalendar(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.calendarCard}>
            <Text style={styles.calendarTitle}>Select Unlock Date</Text>
            <Calendar
              minDate={format(new Date(Date.now() + 86400000), 'yyyy-MM-dd')}
              onDayPress={(day: any) => {
                setUnlockDateStr(day.dateString);
                setShowUnlockCalendar(false);
              }}
              markedDates={
                unlockDateStr
                  ? {
                      [unlockDateStr]: {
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
              {unlockDateStr ? (
                <TouchableOpacity
                  style={styles.clearDateBtn}
                  onPress={() => {
                    setUnlockDateStr('');
                    setShowUnlockCalendar(false);
                  }}
                >
                  <Text style={styles.clearDateText}>Clear date</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.cancelCalendarBtn}
                onPress={() => setShowUnlockCalendar(false)}
              >
                <Text style={styles.cancelCalendarText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  header: {
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 27,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 18,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 3,
    marginBottom: 16,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 9,
  },
  segmentBtnActive: {
    backgroundColor: THEME.colors.surface,
    ...THEME.shadow.card,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  segmentTextActive: {
    color: THEME.colors.ink,
    fontWeight: '600',
  },
  notesContainer: {
    paddingHorizontal: 18,
    paddingBottom: 42,
  },
  loadingWrap: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 28,
    alignItems: 'center',
    marginTop: 12,
    ...THEME.shadow.card,
  },
  emptyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  emptySubtitle: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 16,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  sealedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 18,
    marginBottom: 12,
    ...THEME.shadow.card,
  },
  sealedIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealedEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.inkSecondary,
    letterSpacing: 1,
  },
  sealedTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17,
    fontWeight: '500',
    color: THEME.colors.ink,
    marginTop: 2,
  },
  sealedTime: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    marginTop: 2,
  },
  openPill: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  openPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  letterCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 20,
    marginBottom: 12,
    ...THEME.shadow.card,
  },
  letterTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  categoryBadge: {
    backgroundColor: THEME.colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  deleteBtn: {
    padding: 4,
  },
  letterBody: {
    fontFamily: THEME.fonts.serif,
    fontSize: 16.5,
    color: THEME.colors.ink,
    lineHeight: 25,
  },
  letterTime: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    marginTop: 14,
  },
  writeContainer: {
    paddingHorizontal: 18,
    paddingBottom: 48,
  },
  writeCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    ...THEME.shadow.card,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1,
    marginBottom: 9,
  },
  occasionScroll: {
    gap: 8,
    paddingRight: 8,
  },
  occasionChip: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  occasionChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  occasionChipText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  occasionChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  writeInput: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.inner,
    padding: 14,
    fontSize: 15,
    color: THEME.colors.ink,
    textAlignVertical: 'top',
    height: 150,
    lineHeight: 22,
  },
  charCount: {
    fontSize: 11,
    color: THEME.colors.inkMuted,
    textAlign: 'right',
    marginTop: 6,
  },
  sealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 14,
  },
  sealLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  sealTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  sealHint: {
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
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 14,
    marginTop: 18,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
  timeLockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 18,
    marginBottom: 12,
    ...THEME.shadow.card,
  },
  timeLockedIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeLockedSub: {
    fontSize: 12,
    color: THEME.colors.brand,
    fontWeight: '600',
    marginTop: 3,
  },
  lockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.surfaceMuted,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: THEME.radii.pill,
  },
  lockedPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  waxSealOuter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(189, 85, 104, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waxSealBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#B6465C',
    borderWidth: 1.5,
    borderColor: '#E8B6C0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealedCardWrap: {
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    marginBottom: 12,
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  sealedCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
  },
  letterFlourish: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  letterFlourishLine: {
    flex: 1,
    height: 1,
    backgroundColor: THEME.colors.border,
  },
  letterFlourishMark: {
    fontFamily: THEME.fonts.serif,
    fontStyle: 'italic',
    fontSize: 11.5,
    color: THEME.colors.brand,
  },
  letterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  letterFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  pinnedTag: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  unlockDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 19, 0.35)',
    justifyContent: 'center',
    padding: 20,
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
});
