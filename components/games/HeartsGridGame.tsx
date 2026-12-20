import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Heart, Star, RefreshCw, Play } from 'lucide-react-native';
import {
  GameSessionRecord,
  HeartsGridState,
  applyHeartsGridMove,
  resetHeartsGridRound,
} from '../../lib/games/engine';
import {
  apiResetHeartsGridRound,
  apiSubmitHeartsGridMove,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { THEME } from '../../constants/theme';
import { showToast } from '../ui/Toast';

interface Props {
  session: GameSessionRecord<HeartsGridState>;
  userId: string;
  userName: string;
  partnerName: string;
  isDemo: boolean;
  onSessionUpdated: (updated: GameSessionRecord<HeartsGridState>) => void;
  onSimulateTurn?: () => void;
  onGameActivity?: () => void;
}

export function HeartsGridGame({
  session,
  userId,
  userName,
  partnerName,
  isDemo,
  onSessionUpdated,
  onSimulateTurn,
  onGameActivity,
}: Props) {
  const [busy, setBusy] = useState(false);

  const isP1 = userId === session.state.p1UserId;
  const p1Label = isP1 ? userName || 'You' : partnerName || 'Partner';
  const p2Label = isP1 ? partnerName || 'Partner' : userName || 'You';
  const isMyTurn =
    session.status === 'active' && session.current_turn_user_id === userId;
  const winningSet = new Set(session.state.winningLine || []);

  const handleCellPress = async (idx: number) => {
    if (busy || session.status === 'completed') return;
    if (!isMyTurn) {
      showToast(`Waiting for ${partnerName} to make a move.`, 'info');
      return;
    }
    if (session.state.board[idx] !== null) return;

    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }

    setBusy(true);
    try {
      let updated: GameSessionRecord<HeartsGridState>;
      if (isDemo) {
        updated = applyHeartsGridMove(session, userId, idx);
      } else {
        updated = await apiSubmitHeartsGridMove(session, userId, idx, userName);
      }
      onSessionUpdated(updated);
      onGameActivity?.();
      if (updated.winner_id === userId) {
        showToast('You won this round!', 'love');
      } else if (updated.state.isDraw) {
        showToast('A warm tie — play another round.', 'info');
      }
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setBusy(false);
    }
  };

  const handlePlayAgain = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const updated = isDemo
        ? resetHeartsGridRound(session)
        : await apiResetHeartsGridRound(session);
      onSessionUpdated(updated);
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setBusy(false);
    }
  };

  const statusHeadline =
    session.status === 'completed'
      ? session.state.isDraw
        ? 'Shared Draw'
        : session.winner_id === userId
          ? 'You won this round'
          : `${partnerName} won this round`
      : isMyTurn
        ? 'Your turn to place a mark'
        : `Waiting for ${partnerName}`;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.eyebrow}>HEARTS & ROSES</Text>
          <Text style={styles.title}>{statusHeadline}</Text>
        </View>
        {busy ? <ActivityIndicator size="small" color={THEME.colors.brand} /> : null}
      </View>

      {/* Score Strip */}
      <View style={styles.scoreRow}>
        <View style={styles.scorePill}>
          <Heart size={13} color={THEME.colors.brand} fill={THEME.colors.brand} />
          <Text style={styles.scoreName} numberOfLines={1}>
            {p1Label}: {session.state.scores.p1}
          </Text>
        </View>
        <View style={styles.scorePill}>
          <Text style={styles.scoreName}>Draws: {session.state.scores.draws}</Text>
        </View>
        <View style={styles.scorePill}>
          <Star size={13} color={THEME.colors.ink} fill={THEME.colors.ink} />
          <Text style={styles.scoreName} numberOfLines={1}>
            {p2Label}: {session.state.scores.p2}
          </Text>
        </View>
      </View>

      {/* 3x3 Board */}
      <View style={styles.grid}>
        {session.state.board.map((cell, idx) => {
          const isWinCell = winningSet.has(idx);
          return (
            <TouchableOpacity
              key={idx}
              style={[
                styles.cell,
                isWinCell && styles.cellWinning,
                cell !== null && styles.cellFilled,
              ]}
              onPress={() => handleCellPress(idx)}
              disabled={busy || session.status === 'completed' || cell !== null}
              activeOpacity={0.78}
              accessibilityLabel={`Board square ${idx + 1}`}
            >
              {cell === 'p1' ? (
                <Heart
                  size={30}
                  color={isWinCell ? '#FFFFFF' : THEME.colors.brand}
                  fill={isWinCell ? '#FFFFFF' : THEME.colors.brand}
                  strokeWidth={1.9}
                />
              ) : cell === 'p2' ? (
                <Star
                  size={28}
                  color={isWinCell ? '#FFFFFF' : THEME.colors.ink}
                  fill={isWinCell ? '#FFFFFF' : THEME.colors.surfaceWarm}
                  strokeWidth={1.9}
                />
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Actions */}
      {session.status === 'completed' ? (
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handlePlayAgain}
          disabled={busy}
          activeOpacity={0.85}
        >
          <RefreshCw size={15} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Play another round</Text>
        </TouchableOpacity>
      ) : isDemo && !isMyTurn && onSimulateTurn ? (
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={onSimulateTurn}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Play size={14} color={THEME.colors.brand} />
          <Text style={styles.secondaryBtnText}>
            Simulate {partnerName} turn
          </Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: THEME.colors.brand,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 20,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginTop: 2,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  scorePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  scoreName: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 16,
  },
  cell: {
    width: '31%',
    aspectRatio: 1,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellFilled: {
    backgroundColor: THEME.colors.surfaceWarm,
  },
  cellWinning: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.accentDark,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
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
});
