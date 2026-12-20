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
import { Check, Play, ArrowRight, Heart } from 'lucide-react-native';
import {
  GameSessionRecord,
  KnowMeQuizState,
  QUIZ_QUESTIONS,
  computeQuizAlignment,
  submitKnowMeQuizAnswers,
} from '../../lib/games/engine';
import { apiSubmitQuizRound } from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { THEME } from '../../constants/theme';
import { showToast } from '../ui/Toast';

interface Props {
  session: GameSessionRecord<KnowMeQuizState>;
  userId: string;
  userName: string;
  partnerName: string;
  isDemo: boolean;
  onSessionUpdated: (updated: GameSessionRecord<KnowMeQuizState>) => void;
  onSimulateTurn?: () => void;
  onGameActivity?: () => void;
}

export function KnowMeQuizGame({
  session,
  userId,
  userName,
  partnerName,
  isDemo,
  onSessionUpdated,
  onSimulateTurn,
  onGameActivity,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [myAnswers, setMyAnswers] = useState<Record<string, number>>(
    () => session.state.answers[userId] || {}
  );
  const [myGuesses, setMyGuesses] = useState<Record<string, number>>(
    () => session.state.guesses[userId] || {}
  );
  const [submitting, setSubmitting] = useState(false);

  const questions = useMemo(
    () =>
      session.state.questionIds
        .map((id) => QUIZ_QUESTIONS.find((q) => q.id === id))
        .filter((q): q is NonNullable<typeof q> => Boolean(q)),
    [session.state.questionIds]
  );

  const iCompleted = session.state.completedUsers.includes(userId);
  const bothCompleted =
    session.state.completedUsers.includes(session.state.p1UserId) &&
    session.state.completedUsers.includes(session.state.p2UserId);

  const alignment = useMemo(
    () => (bothCompleted ? computeQuizAlignment(session.state) : null),
    [bothCompleted, session.state]
  );

  const currentQuestion = questions[stepIndex];
  const allAnswered = questions.every(
    (q) => myAnswers[q.id] !== undefined && myGuesses[q.id] !== undefined
  );

  const handleSubmit = async () => {
    if (!allAnswered || submitting) return;
    setSubmitting(true);
    try {
      let updated: GameSessionRecord<KnowMeQuizState>;
      if (isDemo) {
        const nextState = submitKnowMeQuizAnswers(
          session.state,
          userId,
          myAnswers,
          myGuesses
        );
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
        updated = await apiSubmitQuizRound(
          session,
          userId,
          myAnswers,
          myGuesses,
          userName
        );
      }
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {}
        );
      }
      onSessionUpdated(updated);
      onGameActivity?.();
      showToast('Quiz answers saved', 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setSubmitting(false);
    }
  };

  if (bothCompleted && alignment) {
    const partnerId =
      userId === session.state.p1UserId
        ? session.state.p2UserId
        : session.state.p1UserId;
    const myCorrect = alignment.correctGuessesByUser[userId] || 0;
    const partnerCorrect = alignment.correctGuessesByUser[partnerId] || 0;

    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>KNOW ME QUIZ · RESULTS</Text>
        <View style={styles.resultHero}>
          <Text style={styles.resultScore}>{alignment.alignmentPercent}%</Text>
          <Text style={styles.resultLabel}>Couple Alignment</Text>
          <Text style={styles.resultSub}>
            You guessed {myCorrect}/{questions.length} · {partnerName} guessed{' '}
            {partnerCorrect}/{questions.length}
          </Text>
        </View>

        <View style={styles.breakdownList}>
          {alignment.perQuestion.map((item, idx) => {
            const q = QUIZ_QUESTIONS.find((qq) => qq.id === item.questionId);
            if (!q) return null;
            const myAnsIdx = session.state.answers[userId]?.[q.id];
            const partnerAnsIdx = session.state.answers[partnerId]?.[q.id];
            const isP1 = userId === session.state.p1UserId;
            const myGuessRight = isP1 ? item.p1GuessCorrect : item.p2GuessCorrect;

            return (
              <View key={q.id} style={styles.breakdownRow}>
                <Text style={styles.breakdownQ}>
                  {idx + 1}. {q.prompt}
                </Text>
                <Text style={styles.breakdownLine}>
                  You: {myAnsIdx !== undefined ? q.options[myAnsIdx] : '—'}
                </Text>
                <Text style={styles.breakdownLine}>
                  {partnerName}:{' '}
                  {partnerAnsIdx !== undefined ? q.options[partnerAnsIdx] : '—'}
                </Text>
                <View style={styles.matchBadge}>
                  <Heart
                    size={11}
                    color={
                      myGuessRight ? THEME.colors.brand : THEME.colors.inkMuted
                    }
                    fill={myGuessRight ? THEME.colors.brand : 'transparent'}
                  />
                  <Text style={styles.matchBadgeText}>
                    {myGuessRight
                      ? `You predicted ${partnerName} accurately`
                      : `A surprise from ${partnerName}`}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  if (iCompleted) {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>KNOW ME QUIZ</Text>
        <Text style={styles.title}>Your answers are sealed</Text>
        <Text style={styles.waitBody}>
          Once {partnerName} answers the same 5 questions and predicts yours, your
          alignment score and comparison will unlock here.
        </Text>

        {isDemo && onSimulateTurn ? (
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={onSimulateTurn}
            activeOpacity={0.85}
          >
            <Play size={14} color={THEME.colors.brand} />
            <Text style={styles.secondaryBtnText}>
              Simulate {partnerName} finishing quiz
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  if (!currentQuestion) return null;

  const chosenMine = myAnswers[currentQuestion.id];
  const chosenGuess = myGuesses[currentQuestion.id];
  const canAdvance = chosenMine !== undefined && chosenGuess !== undefined;
  const isLast = stepIndex === questions.length - 1;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.eyebrow}>
          QUESTION {stepIndex + 1} OF {questions.length} ·{' '}
          {currentQuestion.category.toUpperCase()}
        </Text>
      </View>

      <Text style={styles.prompt}>{currentQuestion.prompt}</Text>

      <Text style={styles.sectionLabel}>YOUR ANSWER</Text>
      <View style={styles.optionsCol}>
        {currentQuestion.options.map((opt, idx) => {
          const selected = chosenMine === idx;
          return (
            <TouchableOpacity
              key={`mine-${idx}`}
              style={[styles.optionBtn, selected && styles.optionBtnActive]}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  Haptics.selectionAsync().catch(() => {});
                }
                setMyAnswers((prev) => ({ ...prev, [currentQuestion.id]: idx }));
              }}
              activeOpacity={0.82}
            >
              <Text
                style={[styles.optionText, selected && styles.optionTextActive]}
              >
                {opt}
              </Text>
              {selected ? <Check size={14} color="#FFFFFF" /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.sectionLabel, { marginTop: 14 }]}>
        PREDICT {partnerName.toUpperCase()}'S ANSWER
      </Text>
      <View style={styles.optionsCol}>
        {currentQuestion.options.map((opt, idx) => {
          const selected = chosenGuess === idx;
          return (
            <TouchableOpacity
              key={`guess-${idx}`}
              style={[
                styles.optionBtn,
                styles.optionBtnGuess,
                selected && styles.optionBtnGuessActive,
              ]}
              onPress={() => {
                if (Platform.OS !== 'web') {
                  Haptics.selectionAsync().catch(() => {});
                }
                setMyGuesses((prev) => ({ ...prev, [currentQuestion.id]: idx }));
              }}
              activeOpacity={0.82}
            >
              <Text
                style={[
                  styles.optionText,
                  selected && { color: THEME.colors.brand, fontWeight: '600' },
                ]}
              >
                {opt}
              </Text>
              {selected ? <Heart size={13} color={THEME.colors.brand} fill={THEME.colors.brand} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.navRow}>
        {stepIndex > 0 ? (
          <TouchableOpacity
            style={styles.prevBtn}
            onPress={() => setStepIndex((i) => Math.max(0, i - 1))}
            activeOpacity={0.8}
          >
            <Text style={styles.prevBtnText}>Back</Text>
          </TouchableOpacity>
        ) : null}

        {!isLast ? (
          <TouchableOpacity
            style={[styles.primaryBtn, !canAdvance && { opacity: 0.45 }]}
            disabled={!canAdvance}
            onPress={() => setStepIndex((i) => Math.min(questions.length - 1, i + 1))}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Next question</Text>
            <ArrowRight size={15} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              (!allAnswered || submitting) && { opacity: 0.45 },
            ]}
            disabled={!allAnswered || submitting}
            onPress={handleSubmit}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Check size={15} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Seal answers</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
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
  topRow: {
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: THEME.colors.brand,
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
  prompt: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19,
    fontWeight: '500',
    color: THEME.colors.ink,
    lineHeight: 26,
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.inkMuted,
    marginBottom: 8,
  },
  optionsCol: {
    gap: 7,
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  optionBtnActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  optionBtnGuess: {
    backgroundColor: THEME.colors.surface,
  },
  optionBtnGuessActive: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderColor: THEME.colors.brand,
  },
  optionText: {
    flex: 1,
    fontSize: 13,
    color: THEME.colors.ink,
    lineHeight: 18,
  },
  optionTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  navRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  prevBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prevBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  primaryBtn: {
    flex: 1,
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
    paddingHorizontal: 14,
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
  resultSub: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    marginTop: 4,
  },
  breakdownList: {
    gap: 10,
  },
  breakdownRow: {
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 12,
    gap: 4,
  },
  breakdownQ: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 3,
  },
  breakdownLine: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
  },
  matchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  matchBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
});
