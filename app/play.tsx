import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as SecureStore from '../utils/storage';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Shuffle, ArrowRight, Send, Layers } from 'lucide-react-native';
import { apiGetMe, apiSendMessage, formatSupabaseError } from '../lib/supabase/api';
import { THEME } from '../constants/theme';
import { useDemoStore } from '../stores/useDemoStore';
import { showToast } from '../components/ui/Toast';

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

export default function PlayDeckScreen() {
  const insets = useSafeAreaInsets();
  const [deck, setDeck] = useState<'wyr' | 'deep'>('wyr');
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [me, setMe] = useState<any>(null);

  const addDemoMessage = useDemoStore((state) => state.addMessage);

  useEffect(() => {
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
    if (!currentUser?.id || !me?.partner_id) {
      Alert.alert(
        'Not Paired',
        'Connect with your partner to send prompts to chat.'
      );
      return;
    }

    setSending(true);
    try {
      const prefix =
        deck === 'wyr' ? 'Would You Rather — ' : 'Deep Question — ';
      const messageText = `${prefix}${currentCard}`;

      if (currentUser.id === 'demo-user-1') {
        addDemoMessage({
          id: `demo-msg-${Date.now()}`,
          sender_id: currentUser.id,
          receiver_id: me.partner_id,
          text: messageText,
          reactions: [],
          created_at: new Date().toISOString(),
        });
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
        showToast('Prompt sent to chat', 'success');
        return;
      }

      await apiSendMessage({
        senderId: currentUser.id,
        receiverId: me.partner_id,
        text: messageText,
        senderName: me?.name || currentUser?.name,
      });
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      showToast('Prompt sent to chat', 'success');
    } catch (e: any) {
      Alert.alert('Could Not Send', formatSupabaseError(e));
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
          paddingBottom: Math.max(insets.bottom, 20) + 12,
        },
      ]}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <ArrowLeft size={19} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Conversation Deck</Text>
        <Text style={styles.counterMono}>
          {currentNumber} / {totalNumber}
        </Text>
      </View>

      {/* Segmented Switcher */}
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            deck === 'wyr' && styles.segmentBtnActive,
          ]}
          onPress={() => {
            setDeck('wyr');
            setIndex(0);
          }}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.segmentText,
              deck === 'wyr' && styles.segmentTextActive,
            ]}
          >
            Would You Rather
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            deck === 'deep' && styles.segmentBtnActive,
          ]}
          onPress={() => {
            setDeck('deep');
            setIndex(0);
          }}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.segmentText,
              deck === 'deep' && styles.segmentTextActive,
            ]}
          >
            Deep Questions
          </Text>
        </TouchableOpacity>
      </View>

      {/* Layered Prompt Card Stage */}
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

      {/* Controls */}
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
    marginBottom: 16,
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
    fontSize: 16.5,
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
    marginBottom: 18,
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
    minHeight: 340,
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
    paddingVertical: 24,
  },
  promptText: {
    fontFamily: THEME.fonts.serif,
    fontSize: 22,
    fontWeight: '500',
    color: THEME.colors.ink,
    lineHeight: 32,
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
    marginTop: 18,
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
