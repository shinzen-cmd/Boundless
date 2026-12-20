import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as SecureStore from '../utils/storage';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  Shuffle,
  ArrowRight,
  Send,
  Layers,
  Heart,
  HelpCircle,
  SlidersHorizontal,
  MessageCircle,
  Plus,
} from 'lucide-react-native';
import {
  apiCreateGameSession,
  apiGetGameSession,
  apiGetGameSessions,
  apiGetMe,
  apiSendMessage,
  subscribeToGameSessions,
} from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import {
  GameSessionRecord,
  HeartsGridState,
  InteractiveGameType,
  KnowMeQuizState,
  ThisOrThatState,
  TruthDareState,
} from '../lib/games/engine';
import { THEME } from '../constants/theme';
import { useDemoStore } from '../stores/useDemoStore';
import { useEngagementStore } from '../stores/useEngagementStore';
import { showToast } from '../components/ui/Toast';
import {
  HeartsGridGame,
  KnowMeQuizGame,
  ThisOrThatGame,
  TruthDareGame,
} from '../components/games';

const WOULD_YOU_RATHER = [
  'Would you rather fly to see me for 24 hours this weekend or spend a full uninterrupted week together next month?',
  'Would you rather wake up to a handwritten letter on your pillow or a five-minute voice note?',
  'Would you rather cook dinner together in a cabin or explore street food at night in a new city?',
  'Would you rather relive our very first date from the start or jump five years ahead to see our home?',
  'Would you rather fall asleep on a quiet call every night or have a two-hour video picnic every Sunday?',
  'Would you rather know the exact moment I am thinking of you or receive a pause call whenever you are stressed?',
  'Would you rather share wired headphones on a long train ride or play music loud while cooking together?',
  'Would you rather move to my hometown together or choose a brand new city neither of us has lived in?',
  'Would you rather spend a rainy weekend watching films indoors or chasing quiet sunsets outside?',
  'Would you rather read my mind for sixty seconds mid-call or let me read yours?',
  'Would you rather have a slow Sunday morning making breakfast or dress up for a late dinner reservation?',
  'Would you rather keep one shared digital photo archive or a shelf of printed frames at home?',
  'Would you rather trade wardrobes for a day or trade music libraries for a full week?',
  'Would you rather take an unplanned weekend drive or map out every hour of a trip together?',
  'Would you rather mark small monthly milestones or make a tradition out of one yearly trip?',
  'Would you rather keep my jacket permanently or give me something of yours to keep nearby?',
  'Would you rather erase the time zone gap tomorrow or have unlimited flight passes for a year?',
  'Would you rather share three quiet observations every night or seal yearly letters to open later?',
  'Would you rather start every morning with a coffee call or end every night reading together?',
  'Would you rather be snowed in indoors for three days or unplugged by the ocean with no reception?',
];

const DEEP_QUESTIONS = [
  'What small moment happened this week that immediately made you wish I were standing beside you?',
  'Once we live in the same place, what ordinary weekday routine are you looking forward to most?',
  'What is one thing I say or do on calls that settles your nerves without me noticing?',
  'If you could replay one ordinary minute from the last time we saw each other, which one would it be?',
  'What is a small detail about our future home that you have pictured clearly in your head?',
  'On days when distance feels heaviest, what actually makes you feel closer again?',
  'What is something about how we handle distance that makes you genuinely proud of us?',
  'What is one habit or perspective you picked up simply from knowing me?',
  'When you look back through our photos, which frame still feels the most like us?',
  'What small, thoughtful gesture means more to you than any expensive gift?',
  'What quiet worry about our timeline feels lighter whenever we talk through it honestly?',
  'How has your definition of home shifted since the two of us met?',
  'What song immediately brings this chapter of our relationship to mind?',
  'What everyday non-physical detail do you miss most about sharing the same room?',
  'If someone asked how I show care in three words, which words would you pick?',
  'What simple ritual should we start the first week we are finally back in person?',
  'When do you feel most understood and at ease with me?',
  'What compliment from me has stayed in the back of your mind longer than I realize?',
  'If we had forty-eight completely unscheduled hours together, how would we pace them?',
  'What quiet promise would you make to the version of us one year from today?',
];

const GAME_CATALOG: {
  type: InteractiveGameType;
  title: string;
  subtitle: string;
  Icon: any;
}[] = [
  {
    type: 'hearts_grid',
    title: 'Hearts & Roses',
    subtitle: 'Turn-based 3x3 board for two',
    Icon: Heart,
  },
  {
    type: 'know_me_quiz',
    title: 'Know Me Quiz',
    subtitle: 'Answer & predict your partner',
    Icon: HelpCircle,
  },
  {
    type: 'this_or_that',
    title: 'This or That',
    subtitle: '8-card alignment check',
    Icon: SlidersHorizontal,
  },
  {
    type: 'truth_dare',
    title: 'Truth or Tender Dare',
    subtitle: 'Honest prompts & sweet dares',
    Icon: MessageCircle,
  },
];

function getGameTitle(type: string): string {
  return GAME_CATALOG.find((g) => g.type === type)?.title || 'Couple Game';
}

export default function PlayDeckScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ sessionId?: string; gameType?: string }>();

  const [mode, setMode] = useState<'games' | 'deck'>('games');
  const [deck, setDeck] = useState<'wyr' | 'deep'>('wyr');
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [me, setMe] = useState<any>(null);
  const [serverSessions, setServerSessions] = useState<GameSessionRecord[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    params.sessionId || null
  );
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [creatingGame, setCreatingGame] = useState<InteractiveGameType | null>(null);
  const handledDeepLinkRef = useRef<string | null>(null);

  const demoSessions = useDemoStore((state) => state.gameSessions);
  const createDemoSession = useDemoStore((state) => state.createGameSession);
  const upsertDemoSession = useDemoStore((state) => state.upsertGameSession);
  const simulateDemoTurn = useDemoStore((state) => state.simulatePartnerGameTurn);
  const recordDemoCheckin = useDemoStore((state) => state.recordDailyCheckin);
  const addDemoMessage = useDemoStore((state) => state.addMessage);
  const recordEngagementCheckin = useEngagementStore(
    (state) => state.recordRitualCheckin
  );

  const loadUser = useCallback(() => {
    SecureStore.getItemAsync('couple_app_user').then((s) => {
      if (s) {
        try {
          const u = JSON.parse(s);
          setCurrentUser(u);
          setMe(u);
          if (u.id && u.id !== 'demo-user-1') {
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

  const profile = me || currentUser;
  const isDemo = profile?.id === 'demo-user-1';
  const partnerId = profile?.partner_id || null;
  const userName = profile?.name || 'You';
  const partnerName = profile?.partner_name || 'Partner';

  const fetchServerSessions = useCallback(async () => {
    if (!profile?.id || !partnerId || isDemo) return;
    setLoadingSessions(true);
    try {
      const list = await apiGetGameSessions(profile.id, partnerId);
      if (params.sessionId && !list.some((s) => s.id === params.sessionId)) {
        const direct = await apiGetGameSession(params.sessionId).catch(() => null);
        if (direct) {
          setServerSessions([direct, ...list]);
          return;
        }
      }
      setServerSessions(list);
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setLoadingSessions(false);
      setSessionsLoaded(true);
    }
  }, [profile?.id, partnerId, isDemo, params.sessionId]);

  useEffect(() => {
    if (!profile?.id || !partnerId || isDemo) return;
    fetchServerSessions();
    const unsub = subscribeToGameSessions(profile.id, partnerId, () => {
      fetchServerSessions();
    });
    return unsub;
  }, [profile?.id, partnerId, isDemo, fetchServerSessions]);

  const sessions = isDemo ? demoSessions : serverSessions;

  // Handle deep-link parameters (`sessionId` or `gameType`) once per target
  useEffect(() => {
    const deepLinkKey = `${params.sessionId || ''}:${params.gameType || ''}`;
    if (!params.sessionId && !params.gameType) return;
    if (handledDeepLinkRef.current === deepLinkKey) return;

    if (params.sessionId) {
      const hasSession = sessions.some((s) => s.id === params.sessionId);
      if (!isDemo && !sessionsLoaded && !hasSession) return;
      handledDeepLinkRef.current = deepLinkKey;
      setMode('games');
      setSelectedSessionId(params.sessionId);
      return;
    }

    if (params.gameType) {
      if (
        params.gameType === 'would_you_rather' ||
        params.gameType === 'deep_questions'
      ) {
        handledDeepLinkRef.current = deepLinkKey;
        setMode('deck');
        setDeck(params.gameType === 'deep_questions' ? 'deep' : 'wyr');
      } else {
        if (!isDemo && !sessionsLoaded) return;
        handledDeepLinkRef.current = deepLinkKey;
        setMode('games');
        const match =
          sessions.find(
            (s) => s.game_type === params.gameType && s.status === 'active'
          ) || sessions.find((s) => s.game_type === params.gameType);
        if (match) {
          setSelectedSessionId(match.id);
        }
      }
    }
  }, [params.sessionId, params.gameType, sessions, isDemo, sessionsLoaded]);

  const activeSession = useMemo(() => {
    if (!selectedSessionId) return null;
    return sessions.find((s) => s.id === selectedSessionId) || null;
  }, [sessions, selectedSessionId]);

  const handleStartGame = async (gameType: InteractiveGameType) => {
    if (!profile?.id || !partnerId) {
      showToast('Connect with your partner to start a game together.', 'info');
      return;
    }
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }

    if (isDemo) {
      const created = createDemoSession(gameType);
      setSelectedSessionId(created.id);
      return;
    }

    setCreatingGame(gameType);
    try {
      const created = await apiCreateGameSession({
        createdBy: profile.id,
        partnerId,
        gameType,
        senderName: userName,
      });
      setServerSessions((prev) => [
        created,
        ...prev.filter((s) => s.id !== created.id),
      ]);
      setSelectedSessionId(created.id);
      showToast(`${getGameTitle(gameType)} started`, 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setCreatingGame(null);
    }
  };

  const handleSessionUpdated = (updated: GameSessionRecord) => {
    if (isDemo) {
      upsertDemoSession(updated);
    } else {
      setServerSessions((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
    }
  };

  const handleRecordGameActivity = () => {
    if (!profile?.id) return;
    if (isDemo) {
      recordDemoCheckin({ ritualType: 'game' });
    } else {
      recordEngagementCheckin({
        userId: profile.id,
        partnerId,
        ritualType: 'game',
        senderName: userName,
      }).catch(() => {});
    }
  };

  const handleSimulateTurn = () => {
    if (!isDemo || !activeSession) return;
    const updated = simulateDemoTurn(activeSession.id);
    if (updated) {
      showToast(`${partnerName} played their turn`, 'info');
    }
  };

  // Conversation Deck handlers
  const cards = deck === 'wyr' ? WOULD_YOU_RATHER : DEEP_QUESTIONS;
  const currentCard = cards[index % cards.length];
  const currentNumber = String((index % cards.length) + 1).padStart(2, '0');
  const totalNumber = String(cards.length).padStart(2, '0');

  const handleNext = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setIndex((prev) => (prev + 1) % cards.length);
  };

  const handleShuffle = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    let next = Math.floor(Math.random() * cards.length);
    if (next === index && cards.length > 1) {
      next = (index + 1) % cards.length;
    }
    setIndex(next);
  };

  const handleSendToChat = async () => {
    if (!profile?.id || !partnerId) {
      showToast('Connect with your partner to send prompts to chat.', 'info');
      return;
    }

    setSending(true);
    try {
      const prefix =
        deck === 'wyr' ? 'Would You Rather — ' : 'Deep Question — ';
      const messageText = `${prefix}${currentCard}`;

      if (isDemo) {
        addDemoMessage({
          id: `demo-msg-${Date.now()}`,
          sender_id: profile.id,
          receiver_id: partnerId,
          text: messageText,
          reactions: [],
          created_at: new Date().toISOString(),
        });
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
        }
        showToast('Prompt sent to chat', 'success');
        return;
      }

      await apiSendMessage({
        senderId: profile.id,
        receiverId: partnerId,
        text: messageText,
        senderName: userName,
        partnerPublicKey: profile?.partner_public_key,
      });
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {}
        );
      }
      showToast('Prompt sent to chat', 'success');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setSending(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + 12,
          paddingBottom: Math.max(insets.bottom, 20) + 8,
        },
      ]}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (mode === 'games' && activeSession) {
              setSelectedSessionId(null);
            } else {
              router.back();
            }
          }}
          activeOpacity={0.75}
        >
          <ArrowLeft size={19} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {mode === 'games'
            ? activeSession
              ? getGameTitle(activeSession.game_type)
              : 'Play Together'
            : 'Conversation Deck'}
        </Text>
        {mode === 'deck' ? (
          <Text style={styles.counterMono}>
            {currentNumber} / {totalNumber}
          </Text>
        ) : (
          <View style={{ width: 50 }} />
        )}
      </View>

      {/* Top Mode Switcher: Couple Games vs Conversation Deck */}
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segmentBtn, mode === 'games' && styles.segmentBtnActive]}
          onPress={() => setMode('games')}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.segmentText,
              mode === 'games' && styles.segmentTextActive,
            ]}
          >
            Couple Games
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentBtn, mode === 'deck' && styles.segmentBtnActive]}
          onPress={() => setMode('deck')}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.segmentText,
              mode === 'deck' && styles.segmentTextActive,
            ]}
          >
            40-Card Deck
          </Text>
        </TouchableOpacity>
      </View>

      {mode === 'games' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gamesScroll}
        >
          {activeSession ? (
            <View style={{ gap: 14 }}>
              {activeSession.game_type === 'hearts_grid' ? (
                <HeartsGridGame
                  session={activeSession as GameSessionRecord<HeartsGridState>}
                  userId={profile?.id || 'demo-user-1'}
                  userName={userName}
                  partnerName={partnerName}
                  isDemo={isDemo}
                  onSessionUpdated={handleSessionUpdated}
                  onSimulateTurn={handleSimulateTurn}
                  onGameActivity={handleRecordGameActivity}
                />
              ) : activeSession.game_type === 'know_me_quiz' ? (
                <KnowMeQuizGame
                  session={activeSession as GameSessionRecord<KnowMeQuizState>}
                  userId={profile?.id || 'demo-user-1'}
                  userName={userName}
                  partnerName={partnerName}
                  isDemo={isDemo}
                  onSessionUpdated={handleSessionUpdated}
                  onSimulateTurn={handleSimulateTurn}
                  onGameActivity={handleRecordGameActivity}
                />
              ) : activeSession.game_type === 'this_or_that' ? (
                <ThisOrThatGame
                  session={activeSession as GameSessionRecord<ThisOrThatState>}
                  userId={profile?.id || 'demo-user-1'}
                  partnerId={partnerId || ''}
                  userName={userName}
                  partnerName={partnerName}
                  partnerPublicKey={profile?.partner_public_key}
                  isDemo={isDemo}
                  onSessionUpdated={handleSessionUpdated}
                  onSimulateTurn={handleSimulateTurn}
                  onGameActivity={handleRecordGameActivity}
                />
              ) : (
                <TruthDareGame
                  session={activeSession as GameSessionRecord<TruthDareState>}
                  userId={profile?.id || 'demo-user-1'}
                  partnerId={partnerId || ''}
                  userName={userName}
                  partnerName={partnerName}
                  partnerPublicKey={profile?.partner_public_key}
                  isDemo={isDemo}
                  onSessionUpdated={handleSessionUpdated}
                  onSimulateTurn={handleSimulateTurn}
                  onGameActivity={handleRecordGameActivity}
                />
              )}

              <TouchableOpacity
                style={styles.allGamesLink}
                onPress={() => setSelectedSessionId(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.allGamesLinkText}>
                  Back to all games & active rounds
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={styles.sectionEyebrow}>START A NEW GAME</Text>
              <View style={styles.catalogGrid}>
                {GAME_CATALOG.map(({ type, title, subtitle, Icon }) => {
                  const busy = creatingGame === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      style={styles.gameTile}
                      onPress={() => handleStartGame(type)}
                      disabled={Boolean(creatingGame)}
                      activeOpacity={0.82}
                    >
                      <View style={styles.gameTileTop}>
                        <View style={styles.gameIconBox}>
                          <Icon size={18} color={THEME.colors.brand} strokeWidth={1.9} />
                        </View>
                        {busy ? (
                          <ActivityIndicator size="small" color={THEME.colors.brand} />
                        ) : (
                          <Plus size={16} color={THEME.colors.inkMuted} />
                        )}
                      </View>
                      <Text style={styles.gameTileTitle}>{title}</Text>
                      <Text style={styles.gameTileSub}>{subtitle}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.sessionsHeader}>
                <Text style={styles.sectionEyebrow}>ACTIVE & RECENT ROUNDS</Text>
                {loadingSessions ? (
                  <ActivityIndicator size="small" color={THEME.colors.brand} />
                ) : null}
              </View>

              {sessions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No rounds started yet</Text>
                  <Text style={styles.emptySub}>
                    Pick any game above to invite {partnerName} into a quiet round
                    together.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {sessions.map((s) => {
                    const isMyTurn = s.current_turn_user_id === profile?.id;
                    const statusLabel =
                      s.status === 'completed'
                        ? 'Completed'
                        : s.current_turn_user_id
                          ? isMyTurn
                            ? 'Your turn'
                            : `Waiting for ${partnerName}`
                          : 'In progress';
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={styles.sessionRow}
                        onPress={() => setSelectedSessionId(s.id)}
                        activeOpacity={0.82}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sessionTitle}>
                            {getGameTitle(s.game_type)}
                          </Text>
                          <Text style={styles.sessionMeta}>
                            Round {s.round_number} · {statusLabel}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusPill,
                            isMyTurn && s.status === 'active' && styles.statusPillTurn,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              isMyTurn &&
                                s.status === 'active' &&
                                styles.statusPillTextTurn,
                            ]}
                          >
                            {s.status === 'completed' ? 'View' : 'Open'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Preserved 40-prompt Conversation Deck */}
          <View style={styles.deckSubSegment}>
            <TouchableOpacity
              style={[styles.subBtn, deck === 'wyr' && styles.subBtnActive]}
              onPress={() => {
                setDeck('wyr');
                setIndex(0);
              }}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.subBtnText,
                  deck === 'wyr' && styles.subBtnTextActive,
                ]}
              >
                Would You Rather
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.subBtn, deck === 'deep' && styles.subBtnActive]}
              onPress={() => {
                setDeck('deep');
                setIndex(0);
              }}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.subBtnText,
                  deck === 'deep' && styles.subBtnTextActive,
                ]}
              >
                Deep Questions
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.cardStage}>
            <View style={styles.cardStack}>
              <View style={styles.cardShadowLayer} />
              <View style={styles.promptCard}>
                <View style={styles.cardTopRow}>
                  <View style={styles.eyebrowRow}>
                    <Layers size={13} color={THEME.colors.inkMuted} />
                    <Text style={styles.eyebrow}>
                      {deck === 'wyr' ? 'WOULD YOU RATHER' : 'DEEP QUESTIONS'}
                    </Text>
                  </View>
                </View>

                <View style={styles.promptCenter}>
                  <Text style={styles.promptText}>{currentCard}</Text>
                </View>

                <View style={styles.cardFooter}>
                  <View style={styles.hairline} />
                  <TouchableOpacity
                    style={styles.sendChatBtn}
                    onPress={handleSendToChat}
                    disabled={sending}
                    activeOpacity={0.85}
                  >
                    {sending ? (
                      <ActivityIndicator size="small" color={THEME.colors.ink} />
                    ) : (
                      <>
                        <Send size={14} color={THEME.colors.ink} />
                        <Text style={styles.sendChatBtnText}>Send to chat</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={styles.shuffleBtn}
              onPress={handleShuffle}
              activeOpacity={0.82}
            >
              <Shuffle size={17} color={THEME.colors.ink} />
              <Text style={styles.shuffleText}>Shuffle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.nextBtn}
              onPress={handleNext}
              activeOpacity={0.88}
            >
              <Text style={styles.nextText}>Next prompt</Text>
              <ArrowRight size={17} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
    paddingHorizontal: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.2,
  },
  counterMono: {
    fontFamily: THEME.fonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
    minWidth: 50,
    textAlign: 'right',
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 3,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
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
  gamesScroll: {
    paddingBottom: 32,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: THEME.colors.inkMuted,
    marginBottom: 10,
  },
  catalogGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 20,
  },
  gameTile: {
    width: '48.3%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 14,
    ...THEME.shadow.card,
  },
  gameTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  gameIconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: THEME.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameTileTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 15.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 3,
  },
  gameTileSub: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    lineHeight: 16,
  },
  sessionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 16.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 14,
    ...THEME.shadow.card,
  },
  sessionTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 15.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  sessionMeta: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  statusPillTurn: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  statusPillTextTurn: {
    color: '#FFFFFF',
  },
  allGamesLink: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  allGamesLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  deckSubSegment: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  subBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
  },
  subBtnActive: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderColor: THEME.colors.brand,
  },
  subBtnText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  subBtnTextActive: {
    color: THEME.colors.brand,
    fontWeight: '600',
  },
  cardStage: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  cardStack: {
    position: 'relative',
  },
  cardShadowLayer: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    bottom: -8,
    backgroundColor: THEME.colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    opacity: 0.72,
  },
  promptCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 24,
    minHeight: 310,
    justifyContent: 'space-between',
    ...THEME.shadow.elevated,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1.1,
  },
  promptCenter: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 20,
  },
  promptText: {
    fontFamily: THEME.fonts.serif,
    fontSize: 21,
    fontWeight: '500',
    color: THEME.colors.ink,
    lineHeight: 31,
    textAlign: 'center',
  },
  cardFooter: {
    gap: 14,
  },
  hairline: {
    height: 1,
    backgroundColor: THEME.colors.border,
  },
  sendChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingVertical: 11,
    borderRadius: THEME.radii.pill,
  },
  sendChatBtnText: {
    color: THEME.colors.ink,
    fontWeight: '600',
    fontSize: 13.5,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingVertical: 14,
    borderRadius: THEME.radii.pill,
  },
  shuffleText: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  nextBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.colors.brand,
    paddingVertical: 14,
    borderRadius: THEME.radii.pill,
  },
  nextText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
