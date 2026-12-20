import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Play, Send, Heart } from 'lucide-react-native';
import {
  GameSessionRecord,
  THIS_OR_THAT_CARDS,
  ThisOrThatState,
  computeThisOrThatAlignment,
  submitThisOrThatAnswers,
} from '../../lib/games/engine';
import {
  apiSendMessage,
  apiSubmitThisOrThatChoice,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { useDemoStore } from '../../stores/useDemoStore';
import { THEME } from '../../constants/theme';
import { showToast } from '../ui/Toast';

interface Props {
  session: GameSessionRecord<ThisOrThatState>;
  userId: string;
  partnerId: string;
  userName: string;
  partnerName: string;
  partnerPublicKey?: string | null;
  isDemo: boolean;
  onSessionUpdated: (updated: GameSessionRecord<ThisOrThatState>) => void;
  onSimulateTurn?: () => void;
  onGameActivity?: () => void;
}

export function ThisOrThatGame({
  session,
  userId,
  partnerId,
  userName,
  partnerName,
  partnerPublicKey,
  isDemo,
  onSessionUpdated,
  onSimulateTurn,
  onGameActivity,
}: Props) {
  const [cardIdx, setCardIdx] = useState(0);
  const [choices, setChoices] = useState<Record<string, 'A' | 'B'>>(
    () => session.state.answers[userId] || {}
  );
  const [submitting, setSubmitting] = useState(false);
  const [sendingToChat, setSendingToChat] = useState<string | null>(null);
  const addDemoMessage = useDemoStore((s) => s.addMessage);

  const cards = useMemo(
    () =>
      session.state.cardIds
        .map((id) => THIS_OR_THAT_CARDS.find((c) => c.id === id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c)),
    [session.state.cardIds]
  );

  const iCompleted = session.state.completedUsers.includes(userId);
  const bothCompleted =
    session.state.completedUsers.includes(session.state.p1UserId) &&
    session.state.completedUsers.includes(session.state.p2UserId);

  const alignment = useMemo(
    () => (bothCompleted ? computeThisOrThatAlignment(session.state) : null),
    [bothCompleted, session.state]
  );

  const allPicked = cards.every((c) => choices[c.id] === 'A' || choices[c.id] === 'B');
  const activeCard = cards[cardIdx];

  const handleSelect = (choice: 'A' | 'B') => {
    if (!activeCard) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    const next = { ...choices, [activeCard.id]: choice };
    setChoices(next);
    if (cardIdx < cards.length - 1) {
      setTimeout(() => setCardIdx((i) => Math.min(cards.length - 1, i + 1)), 140);
    }
  };

  const handleSubmit = async () => {
    if (!allPicked || submitting) return;
    setSubmitting(true);
    try {
      let updated: GameSessionRecord<ThisOrThatState>;
      if (isDemo) {
        const nextState = submitThisOrThatAnswers(session.state, userId, choices);
        const bothDone =
          nextState.completedUsers.includes(nextState.p1UserId) &&
          nextState.completedUsers.includes(nextState.p2UserId);
        updated = {
          ...session,
          state: nextState,
          status: bothDone ? 'completed' : 'active',
          round_number: session.round_number + 1,
          updated_at: new Date().toISOString(),
        };
      } else {
        updated = await apiSubmitThisOrThatChoice(
          session,
          userId,
          choices,
          userName
        );
      }
      onSessionUpdated(updated);
      onGameActivity?.();
      showToast('Preferences saved', 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscussInChat = async (cardId: string, prompt: string) => {
    if (!partnerId) return;
    setSendingToChat(cardId);
    try {
      if (isDemo) {
        addDemoMessage({
          id: `demo-tot-${Date.now()}`,
          sender_id: userId,
          receiver_id: partnerId,
          text: prompt,
          reactions: [],
          is_read: false,
          created_at: new Date().toISOString(),
        });
      } else {
        await apiSendMessage({
          senderId: userId,
          receiverId: partnerId,
          text: prompt,
          senderName: userName,
          partnerPublicKey,
        });
      }
      showToast('Sent to Chat', 'success');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setSendingToChat(null);
    }
  };

  if (bothCompleted && alignment) {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>THIS OR THAT · ALIGNMENT</Text>
        <View style={styles.resultHero}>
          <Text style={styles.resultScore}>{alignment.alignmentPercent}%</Text>
          <Text style={styles.resultLabel}>
            Matched on {alignment.matchedCount} of {alignment.totalCards} cards
          </Text>
        </View>

        {alignment.surprises.length > 0 ? (
          <View style={styles.surpriseSection}>
            <Text style={styles.sectionLabel}>FUN SURPRISES TO TALK ABOUT</Text>
            {alignment.surprises.map((card) => {
              const myPick = session.state.answers[userId]?.[card.id];
              const myLabel = myPick === 'A' ? card.optionA : card.optionB;
              const partnerLabel = myPick === 'A' ? card.optionB : card.optionA;
              const chatPrompt = `This or That (${card.category}): I picked "${myLabel}" while you picked "${partnerLabel}" — tell me why!`;

              return (
                <View key={card.id} style={styles.surpriseRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.surpriseCat}>{card.category}</Text>
                    <Text style={styles.surpriseText}>
                      You: {myLabel} · {partnerName}: {partnerLabel}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.discussBtn}
                    onPress={() => handleDiscussInChat(card.id, chatPrompt)}
                    disabled={sendingToChat === card.id}
                    activeOpacity={0.8}
                  >
                    <Send size={12} color={THEME.colors.brand} />
                    <Text style={styles.discussBtnText}>Discuss</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.perfectRow}>
            <Heart size={15} color={THEME.colors.brand} fill={THEME.colors.brand} />
            <Text style={styles.perfectText}>
              You picked the exact same answer on every single card.
            </Text>
          </View>
        )}
      </View>
    );
  }

  if (iCompleted) {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>THIS OR THAT</Text>
        <Text style={styles.title}>Your deck is complete</Text>
        <Text style={styles.waitBody}>
          Waiting for {partnerName} to tap through their 8 cards so we can reveal
          your alignment and surprises.
        </Text>
        {isDemo && onSimulateTurn ? (
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={onSimulateTurn}
            activeOpacity={0.85}
          >
            <Play size={14} color={THEME.colors.brand} />
            <Text style={styles.secondaryBtnText}>
              Simulate {partnerName} completing deck
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  if (!activeCard) return null;
  const picked = choices[activeCard.id];

  return (
    <View style={styles.card}>
      <View style={styles.topBar}>
        <Text style={styles.eyebrow}>
          CARD {cardIdx + 1} OF {cards.length} · {activeCard.category.toUpperCase()}
        </Text>
        <Text style={styles.countText}>
          {Object.keys(choices).length}/{cards.length} picked
        </Text>
      </View>

      <View style={styles.dotsRow}>
        {cards.map((c, idx) => (
          <TouchableOpacity
            key={c.id}
            onPress={() => setCardIdx(idx)}
            style={[
              styles.dot,
              choices[c.id] && styles.dotDone,
              idx === cardIdx && styles.dotCurrent,
            ]}
          />
        ))}
      </View>

      <View style={styles.splitCol}>
        <TouchableOpacity
          style={[styles.choiceCard, picked === 'A' && styles.choiceCardActive]}
          onPress={() => handleSelect('A')}
          activeOpacity={0.82}
        >
          <Text
            style={[
              styles.choiceTag,
              picked === 'A' && { color: 'rgba(255,255,255,0.8)' },
            ]}
          >
            OPTION A
          </Text>
          <Text
            style={[
              styles.choiceText,
              picked === 'A' && { color: '#FFFFFF' },
            ]}
          >
            {activeCard.optionA}
          </Text>
        </TouchableOpacity>

        <Text style={styles.orDivider}>or</Text>

        <TouchableOpacity
          style={[styles.choiceCard, picked === 'B' && styles.choiceCardActive]}
          onPress={() => handleSelect('B')}
          activeOpacity={0.82}
        >
          <Text
            style={[
              styles.choiceTag,
              picked === 'B' && { color: 'rgba(255,255,255,0.8)' },
            ]}
          >
            OPTION B
          </Text>
          <Text
            style={[
              styles.choiceText,
              picked === 'B' && { color: '#FFFFFF' },
            ]}
          >
            {activeCard.optionB}
          </Text>
        </TouchableOpacity>
      </View>

      {allPicked ? (
        <TouchableOpacity
          style={[styles.primaryBtn, submitting && { opacity: 0.5 }]}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Check size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Reveal alignment</Text>
            </>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    ...THEME.shadow.card,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: THEME.colors.brand,
  },
  countText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  dot: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  dotDone: {
    backgroundColor: THEME.colors.borderStrong,
  },
  dotCurrent: {
    backgroundColor: THEME.colors.brand,
  },
  splitCol: {
    gap: 10,
    marginBottom: 16,
  },
  choiceCard: {
    backgroundColor: THEME.colors.bg,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    borderRadius: 16,
    padding: 18,
  },
  choiceCardActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.accentDark,
  },
  choiceTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.inkMuted,
    marginBottom: 6,
  },
  choiceText: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17.5,
    fontWeight: '500',
    color: THEME.colors.ink,
    lineHeight: 24,
  },
  orDivider: {
    textAlign: 'center',
    fontFamily: THEME.fonts.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: THEME.colors.inkMuted,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 21,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginTop: 4,
    marginBottom: 8,
  },
  waitBody: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 20,
    marginBottom: 16,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.pill,
    paddingVertical: 12,
  },
  secondaryBtnText: {
    color: THEME.colors.brand,
    fontSize: 13.5,
    fontWeight: '600',
  },
  resultHero: {
    alignItems: 'center',
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.inner,
    paddingVertical: 18,
    marginTop: 10,
    marginBottom: 14,
  },
  resultScore: {
    fontFamily: THEME.fonts.serif,
    fontSize: 38,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  resultLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginTop: 2,
  },
  surpriseSection: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.inkMuted,
    marginBottom: 4,
  },
  surpriseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 12,
  },
  surpriseCat: {
    fontSize: 10.5,
    fontWeight: '700',
    color: THEME.colors.brand,
    marginBottom: 2,
  },
  surpriseText: {
    fontSize: 12.5,
    color: THEME.colors.ink,
    lineHeight: 18,
  },
  discussBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  discussBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  perfectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.surfaceWarm,
    padding: 12,
    borderRadius: THEME.radii.control,
  },
  perfectText: {
    flex: 1,
    fontSize: 13,
    color: THEME.colors.ink,
  },
});
