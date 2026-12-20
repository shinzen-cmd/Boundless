import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { RefreshCw, Send, Play, Check } from 'lucide-react-native';
import {
  GameSessionRecord,
  TruthDarePrompt,
  TruthDareState,
  applyTruthDareTurn,
  pickTruthOrDarePrompt,
} from '../../lib/games/engine';
import {
  apiSendMessage,
  apiSubmitTruthDareTurn,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { useDemoStore } from '../../stores/useDemoStore';
import { THEME } from '../../constants/theme';
import { showToast } from '../ui/Toast';

interface Props {
  session: GameSessionRecord<TruthDareState>;
  userId: string;
  partnerId: string;
  userName: string;
  partnerName: string;
  partnerPublicKey?: string | null;
  isDemo: boolean;
  onSessionUpdated: (updated: GameSessionRecord<TruthDareState>) => void;
  onSimulateTurn?: () => void;
  onGameActivity?: () => void;
}

export function TruthDareGame({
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
  const [selectedKind, setSelectedKind] = useState<'truth' | 'dare'>('truth');
  const [activePrompt, setActivePrompt] = useState<TruthDarePrompt>(() =>
    pickTruthOrDarePrompt(session.state, 'truth', session.round_number + 1)
  );
  const [responseText, setResponseText] = useState('');
  const [alsoShareChat, setAlsoShareChat] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const addDemoMessage = useDemoStore((s) => s.addMessage);

  const isMyTurn = session.current_turn_user_id === userId;

  const drawPrompt = (kind: 'truth' | 'dare', seedOffset = 0) => {
    setSelectedKind(kind);
    setActivePrompt(
      pickTruthOrDarePrompt(
        session.state,
        kind,
        Date.now() + seedOffset + session.round_number
      )
    );
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const handleSubmitTurn = async (overrideReply?: string) => {
    const finalReply = (overrideReply ?? responseText).trim();
    if (!finalReply) {
      showToast(
        selectedKind === 'truth'
          ? 'Write your honest answer before passing the turn.'
          : 'Write a quick note or tap Complete Dare.',
        'info'
      );
      return;
    }

    setSubmitting(true);
    try {
      let updated: GameSessionRecord<TruthDareState>;
      if (isDemo) {
        updated = applyTruthDareTurn(
          session,
          userId,
          selectedKind,
          activePrompt.id,
          activePrompt.prompt,
          finalReply
        );
      } else {
        updated = await apiSubmitTruthDareTurn(
          session,
          userId,
          selectedKind,
          activePrompt.id,
          activePrompt.prompt,
          finalReply,
          userName
        );
      }

      if (alsoShareChat && partnerId) {
        const chatMsg = `${selectedKind === 'truth' ? 'Truth' : 'Tender Dare'} — ${activePrompt.prompt}\n\n${finalReply}`;
        if (isDemo) {
          addDemoMessage({
            id: `demo-td-msg-${Date.now()}`,
            sender_id: userId,
            receiver_id: partnerId,
            text: chatMsg,
            reactions: [],
            is_read: false,
            created_at: new Date().toISOString(),
          });
        } else {
          apiSendMessage({
            senderId: userId,
            receiverId: partnerId,
            text: chatMsg,
            senderName: userName,
            partnerPublicKey,
          }).catch(() => {});
        }
      }

      setResponseText('');
      onSessionUpdated(updated);
      onGameActivity?.();
      showToast(`Turn passed to ${partnerName}`, 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>TRUTH OR TENDER DARE</Text>
      <Text style={styles.title}>
        {isMyTurn ? 'Your turn' : `Waiting for ${partnerName}`}
      </Text>

      {isMyTurn ? (
        <>
          <View style={styles.kindRow}>
            <TouchableOpacity
              style={[
                styles.kindBtn,
                selectedKind === 'truth' && styles.kindBtnActive,
              ]}
              onPress={() => drawPrompt('truth', 11)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.kindText,
                  selectedKind === 'truth' && styles.kindTextActive,
                ]}
              >
                Truth
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.kindBtn,
                selectedKind === 'dare' && styles.kindBtnActive,
              ]}
              onPress={() => drawPrompt('dare', 29)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.kindText,
                  selectedKind === 'dare' && styles.kindTextActive,
                ]}
              >
                Tender Dare
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.promptBox}>
            <View style={styles.promptMetaRow}>
              <Text style={styles.promptCat}>
                {selectedKind.toUpperCase()} · {activePrompt.category.toUpperCase()}
              </Text>
              <TouchableOpacity
                onPress={() => drawPrompt(selectedKind, Math.floor(Math.random() * 999))}
                style={styles.rerollBtn}
              >
                <RefreshCw size={12} color={THEME.colors.brand} />
                <Text style={styles.rerollText}>New card</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.promptText}>{activePrompt.prompt}</Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder={
              selectedKind === 'truth'
                ? 'Write your honest answer...'
                : 'Share a note about how you did the dare...'
            }
            placeholderTextColor={THEME.colors.inkMuted}
            value={responseText}
            onChangeText={setResponseText}
            multiline
          />

          <TouchableOpacity
            style={styles.shareToggleRow}
            onPress={() => setAlsoShareChat((v) => !v)}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.checkbox,
                alsoShareChat && styles.checkboxActive,
              ]}
            >
              {alsoShareChat ? <Check size={12} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.shareToggleText}>
              Also share this moment to Chat
            </Text>
          </TouchableOpacity>

          <View style={styles.actionsRow}>
            {selectedKind === 'dare' && !responseText.trim() ? (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() =>
                  handleSubmitTurn('Completed this tender dare for you.')
                }
                disabled={submitting}
                activeOpacity={0.85}
              >
                <Check size={14} color={THEME.colors.brand} />
                <Text style={styles.secondaryBtnText}>Mark dare done</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.primaryBtn, submitting && { opacity: 0.5 }]}
                onPress={() => handleSubmitTurn()}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Send size={14} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Send & pass turn</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </>
      ) : (
        <View style={styles.waitBox}>
          <Text style={styles.waitText}>
            It is {partnerName}'s turn to draw a Truth or Tender Dare. You will
            get a notification as soon as they reply.
          </Text>
          {isDemo && onSimulateTurn ? (
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={onSimulateTurn}
              activeOpacity={0.85}
            >
              <Play size={14} color={THEME.colors.brand} />
              <Text style={styles.secondaryBtnText}>
                Simulate {partnerName} turn
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      {session.state.history.length > 0 ? (
        <View style={styles.historySection}>
          <Text style={styles.historyHeader}>RECENT TURNS</Text>
          {session.state.history.slice(0, 6).map((entry) => (
            <View key={entry.id} style={styles.historyItem}>
              <Text style={styles.historyMeta}>
                {entry.playerId === userId ? 'You' : partnerName} ·{' '}
                {entry.kind === 'truth' ? 'Truth' : 'Tender Dare'}
              </Text>
              <Text style={styles.historyPrompt}>{entry.promptText}</Text>
              <Text style={styles.historyReply}>"{entry.responseText}"</Text>
            </View>
          ))}
        </View>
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
    marginTop: 2,
    marginBottom: 14,
  },
  kindRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kindBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
  },
  kindBtnActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  kindText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  kindTextActive: {
    color: '#FFFFFF',
  },
  promptBox: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.inner,
    padding: 15,
    marginBottom: 12,
  },
  promptMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  promptCat: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: THEME.colors.brand,
  },
  rerollBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rerollText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  promptText: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17.5,
    color: THEME.colors.ink,
    lineHeight: 25,
  },
  input: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 13,
    paddingVertical: 11,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 14,
    color: THEME.colors.ink,
    marginBottom: 10,
  },
  shareToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  shareToggleText: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    fontWeight: '500',
  },
  actionsRow: {
    gap: 8,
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
  waitBox: {
    gap: 12,
  },
  waitText: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 20,
  },
  historySection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    gap: 10,
  },
  historyHeader: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.inkMuted,
  },
  historyItem: {
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 12,
    gap: 4,
  },
  historyMeta: {
    fontSize: 10.5,
    fontWeight: '700',
    color: THEME.colors.brand,
  },
  historyPrompt: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
  },
  historyReply: {
    fontFamily: THEME.fonts.serif,
    fontSize: 14,
    color: THEME.colors.ink,
    lineHeight: 20,
  },
});
