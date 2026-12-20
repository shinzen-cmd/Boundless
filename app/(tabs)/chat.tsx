import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  FlatList,
  Alert,
  ActivityIndicator,
  Modal,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../../utils/storage';
import { useQuery } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import {
  Send,
  Mic,
  Play,
  Pause,
  Image as ImageIcon,
  Check,
  CheckCheck,
  Heart,
  ThumbsUp,
  Smile,
  Flame,
  Star,
  Bookmark,
  Link2,
  Lock,
  EyeOff,
  Reply,
  X,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { showToast } from '../../components/ui/Toast';
import {
  apiGetMe,
  apiGetMessages,
  apiSendMessage,
  apiUpdateMessageReaction,
  apiUploadFile,
  apiMarkMessagesRead,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { supabase } from '../../lib/supabase/client';
import { THEME } from '../../constants/theme';
import { useDemoStore } from '../../stores/useDemoStore';
import {
  encodeMessagePayload,
  getPlainMessagePreview,
  parseMessagePayload,
  ReplyQuote,
} from '../../utils/messagePayload';

let Audio: any = null;
let ExpoAudio: any = null;
if (Platform.OS !== 'web') {
  try {
    Audio = require('expo-av').Audio;
  } catch (e) {}

  try {
    ExpoAudio = require('expo-audio');
  } catch (e) {}
}

const REACTION_OPTIONS = [
  { key: 'heart', Icon: Heart, color: THEME.colors.accent, fill: THEME.colors.accent },
  { key: 'thumbs_up', Icon: ThumbsUp, color: THEME.colors.ink, fill: 'transparent' },
  { key: 'smile', Icon: Smile, color: THEME.colors.ink, fill: 'transparent' },
  { key: 'flame', Icon: Flame, color: THEME.colors.accent, fill: 'transparent' },
  { key: 'star', Icon: Star, color: THEME.colors.ink, fill: 'transparent' },
  { key: 'bookmark', Icon: Bookmark, color: THEME.colors.ink, fill: 'transparent' },
] as const;

const LEGACY_REACTION_KEYS: Record<string, string> = {
  '\u2764\uFE0F': 'heart',
  '\u2764': 'heart',
  '\uD83E\uDD70': 'heart',
  '\uD83D\uDC4D': 'thumbs_up',
  '\uD83D\uDE02': 'smile',
  '\uD83D\uDE2E': 'smile',
  '\uD83D\uDE22': 'smile',
  '\uD83D\uDD25': 'flame',
  '\uD83D\uDCAF': 'star',
};

function renderReactionIcon(rawKey: string, size = 12) {
  const normalized = LEGACY_REACTION_KEYS[rawKey] || rawKey;
  const match =
    REACTION_OPTIONS.find((opt) => opt.key === normalized) || REACTION_OPTIONS[0];
  const { Icon, color, fill } = match;
  return <Icon size={size} color={color} fill={fill} strokeWidth={2} />;
}

function formatMsgTime(dateStr: string) {
  const d = new Date(dateStr);
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return `Yesterday ${format(d, 'h:mm a')}`;
  return format(d, 'MMM d, h:mm a');
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [me, setMe] = useState<any>(null);
  const [inputText, setInputText] = useState('');
  const [selectedMsgForReaction, setSelectedMsgForReaction] = useState<any>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [localMessages, setLocalMessages] = useState<any[]>([]);
  const [whisperMode, setWhisperMode] = useState(false);
  const [revealedWhispers, setRevealedWhispers] = useState<Record<string, boolean>>({});
  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [viewingImage, setViewingImage] = useState<{
    uri: string;
    senderName: string;
    createdAt: string;
  } | null>(null);
  const typingChannelRef = useRef<any>(null);
  const typingTimeoutRef = useRef<any>(null);
  const flatListRef = useRef<FlatList>(null);

  const demoMessages = useDemoStore((state) => state.messages);
  const addDemoMessage = useDemoStore((state) => state.addMessage);
  const updateDemoMessageReactions = useDemoStore(
    (state) => state.updateMessageReactions
  );

  // Audio Recording (expo-av with expo-audio fallback)
  const [recording, setRecording] = useState<any>(null);
  const recorderRef = useRef<any>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const timerRef = useRef<any>(null);

  // Audio Playback
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const soundRef = useRef<any>(null);
  const audioPlayerRef = useRef<any>(null);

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

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    );

    return () => {
      showSub.remove();
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const isDemo = currentUser?.id === 'demo-user-1';

  // Fetch messages
  const { data: serverMessages = [], refetch: refetchMessages } = useQuery({
    queryKey: ['messages', currentUser?.id, me?.partner_id, me?.partner_public_key],
    queryFn: () =>
      currentUser?.id && me?.partner_id
        ? apiGetMessages(currentUser.id, me.partner_id, me?.partner_public_key)
        : [],
    enabled: !!currentUser?.id && !!me?.partner_id && !isDemo,
    refetchInterval: 4000,
  });

  const messages = isDemo
    ? demoMessages
    : serverMessages.length > 0
      ? [...serverMessages, ...localMessages]
      : localMessages;

  // Supabase Realtime Subscription
  useEffect(() => {
    if (!currentUser?.id || !me?.partner_id || isDemo) return;

    const channel = supabase
      .channel('public:messages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => {
          refetchMessages();
          apiMarkMessagesRead(currentUser.id, me.partner_id).catch(() => {});
        }
      )
      .subscribe();

    const typingRoom = `typing:${[currentUser.id, me.partner_id].sort().join('_')}`;
    const typingChannel = supabase.channel(typingRoom, {
      config: { presence: { key: currentUser.id } },
    });

    typingChannel
      .on('presence', { event: 'sync' }, () => {
        const state = typingChannel.presenceState() as Record<string, any[]>;
        const partnerEntries = state[me.partner_id] || [];
        setPartnerTyping(partnerEntries.some((entry) => Boolean(entry?.typing)));
      })
      .subscribe();

    typingChannelRef.current = typingChannel;
    apiMarkMessagesRead(currentUser.id, me.partner_id).catch(() => {});

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(typingChannel);
      typingChannelRef.current = null;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [currentUser?.id, me?.partner_id, isDemo, refetchMessages]);

  const handleInputChange = (val: string) => {
    setInputText(val);
    if (typingChannelRef.current && currentUser?.id && !isDemo) {
      typingChannelRef.current
        .track({ user_id: currentUser.id, typing: val.trim().length > 0 })
        .catch(() => {});
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        typingChannelRef.current
          ?.track({ user_id: currentUser.id, typing: false })
          .catch(() => {});
      }, 2400);
    }
  };

  // Send Text Message
  const handleSendText = async () => {
    if (!inputText.trim() || !currentUser?.id || !me?.partner_id) return;
    const rawText = inputText.trim();
    const encodedText = encodeMessagePayload({
      text: rawText,
      isWhisper: whisperMode,
      replyTo,
    });
    setInputText('');
    setWhisperMode(false);
    setReplyTo(null);

    if (typingChannelRef.current && !isDemo) {
      typingChannelRef.current
        .track({ user_id: currentUser.id, typing: false })
        .catch(() => {});
    }

    if (isDemo) {
      addDemoMessage({
        id: `demo-msg-${Date.now()}`,
        sender_id: currentUser.id,
        receiver_id: me.partner_id,
        text: encodedText,
        reactions: [],
        is_read: false,
        created_at: new Date().toISOString(),
      });
      return;
    }

    try {
      await apiSendMessage({
        senderId: currentUser.id,
        receiverId: me.partner_id,
        text: encodedText,
        senderName: currentUser.name,
        partnerPublicKey: me?.partner_public_key,
      });
      refetchMessages();
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    }
  };

  // Send Image Message
  const handlePickImage = async () => {
    if (!currentUser?.id || !me?.partner_id || uploadingImage) return;
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
      });

      if (!res.canceled && res.assets?.[0]) {
        if (isDemo) {
          addDemoMessage({
            id: `demo-msg-${Date.now()}`,
            sender_id: currentUser.id,
            receiver_id: me.partner_id,
            imageUrl: res.assets[0].uri,
            reactions: [],
            created_at: new Date().toISOString(),
          });
          return;
        }

        setUploadingImage(true);
        try {
          const url = await apiUploadFile('photos', res.assets[0].uri, 'image/jpeg');
          if (url) {
            await apiSendMessage({
              senderId: currentUser.id,
              receiverId: me.partner_id,
              imageUrl: url,
              senderName: currentUser.name,
            });
            refetchMessages();
          }
        } catch (e: any) {
          showToast(formatAppError(e, 'storage'), 'error', 4000);
        } finally {
          setUploadingImage(false);
        }
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 4000);
    }
  };

  // Voice Note Recording
  const startRecording = async () => {
    if (!Audio && !ExpoAudio) {
      showToast('Voice notes are supported in the iOS and Android apps.', 'info');
      return;
    }

    try {
      let granted = false;
      if (Audio?.requestPermissionsAsync) {
        const res = await Audio.requestPermissionsAsync();
        granted = res.granted;
      } else if (ExpoAudio?.requestRecordingPermissionsAsync) {
        const res = await ExpoAudio.requestRecordingPermissionsAsync();
        granted = res.granted;
      }

      if (!granted) {
        showToast('Microphone permission is needed for voice notes.', 'error');
        return;
      }

      if (Audio?.Recording) {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
        });

        const newRecording = new Audio.Recording();
        await newRecording.prepareToRecordAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
        await newRecording.startAsync();
        setRecording(newRecording);
      } else if (ExpoAudio?.AudioRecorder) {
        const recorder = new ExpoAudio.AudioRecorder(
          ExpoAudio.RecordingPresets.HIGH_QUALITY
        );
        await recorder.record();
        recorderRef.current = recorder;
      }

      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((sec) => sec + 1);
      }, 1000);
    } catch (e: any) {
      console.warn('Record start error:', formatAppError(e, 'media'));
      showToast(formatAppError(e, 'media'), 'error', 3600);
    }
  };

  const stopRecording = async () => {
    try {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsRecording(false);
      const duration = recordingSeconds;
      setRecordingSeconds(0);

      let uri: string | null = null;
      if (recording) {
        await recording.stopAndUnloadAsync();
        await Audio?.setAudioModeAsync?.({
          allowsRecordingIOS: false,
        });
        uri = recording.getURI();
        setRecording(null);
      } else if (recorderRef.current) {
        await recorderRef.current.stop();
        uri = recorderRef.current.uri;
        recorderRef.current = null;
      }

      if (uri && currentUser?.id && me?.partner_id) {
        if (isDemo) {
          addDemoMessage({
            id: `demo-msg-${Date.now()}`,
            sender_id: currentUser.id,
            receiver_id: me.partner_id,
            audioUrl: uri,
            audioDuration: duration || 1,
            reactions: [],
            created_at: new Date().toISOString(),
          });
          return;
        }
        const url = await apiUploadFile('audio', uri, 'audio/m4a');
        if (url) {
          await apiSendMessage({
            senderId: currentUser.id,
            receiverId: me.partner_id,
            audioUrl: url,
            audioDuration: duration || 1,
            senderName: currentUser.name,
          });
          refetchMessages();
        }
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 4000);
    }
  };

  // Play Audio
  const togglePlayAudio = async (msgId: string, audioUrl: string) => {
    try {
      if (playingAudioId === msgId) {
        if (soundRef.current) {
          await soundRef.current.stopAsync();
          await soundRef.current.unloadAsync();
          soundRef.current = null;
        }
        if (audioPlayerRef.current) {
          audioPlayerRef.current.pause();
          audioPlayerRef.current = null;
        }
        setPlayingAudioId(null);
        return;
      }

      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }

      if (Audio?.Sound) {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
        });

        const { sound: newSound } = await Audio.Sound.createAsync(
          { uri: audioUrl },
          { shouldPlay: true }
        );
        soundRef.current = newSound;
        setPlayingAudioId(msgId);

        newSound.setOnPlaybackStatusUpdate((status: any) => {
          if (status.isLoaded && status.didJustFinish) {
            setPlayingAudioId(null);
            newSound.unloadAsync().catch(() => {});
            soundRef.current = null;
          }
        });
      } else if (ExpoAudio?.createAudioPlayer) {
        const player = ExpoAudio.createAudioPlayer({ uri: audioUrl });
        audioPlayerRef.current = player;
        player.play();
        setPlayingAudioId(msgId);

        player.addListener('playbackStatusUpdate', (status: any) => {
          if (status.didJustFinish) {
            setPlayingAudioId(null);
            audioPlayerRef.current = null;
          }
        });
      }
    } catch (e: any) {
      console.warn('Audio play error:', formatAppError(e, 'media'));
      showToast(formatAppError(e, 'media'), 'error', 3200);
      setPlayingAudioId(null);
    }
  };

  const handleAddReaction = async (reactionKey: string) => {
    if (!selectedMsgForReaction) return;
    const current = selectedMsgForReaction.reactions || [];
    const updated = [...current, { emoji: reactionKey, userId: currentUser?.id }];
    const targetId = selectedMsgForReaction.id;

    if (isDemo || String(targetId).startsWith('demo-')) {
      updateDemoMessageReactions(targetId, updated);
      setSelectedMsgForReaction(null);
      return;
    }

    try {
      await apiUpdateMessageReaction(targetId, updated);
      setSelectedMsgForReaction(null);
      refetchMessages();
    } catch (e: any) {
      setSelectedMsgForReaction(null);
      showToast(formatAppError(e), 'error', 3600);
    }
  };

  const handleReplyFromModal = () => {
    if (!selectedMsgForReaction) return;
    const isMine = selectedMsgForReaction.sender_id === currentUser?.id;
    const snippet =
      getPlainMessagePreview(selectedMsgForReaction.text) ||
      (selectedMsgForReaction.imageUrl || selectedMsgForReaction.image_url
        ? 'Photo'
        : 'Voice note');
    setReplyTo({
      id: selectedMsgForReaction.id,
      senderName: isMine
        ? 'You'
        : me?.partner_name || 'Partner',
      snippet,
    });
    setSelectedMsgForReaction(null);
  };

  const renderMessage = ({ item }: { item: any }) => {
    const isMe = item.sender_id === currentUser?.id;
    const parsed = parseMessagePayload(item.text);
    const whisperRevealed = Boolean(revealedWhispers[item.id]);
    const imageUri = item.imageUrl || item.image_url || null;

    const bubbleInner = (
      <>
        {parsed.replyTo ? (
          <View
            style={[
              styles.quoteBox,
              isMe ? styles.quoteBoxRight : styles.quoteBoxLeft,
            ]}
          >
            <Text
              style={[
                styles.quoteAuthor,
                isMe
                  ? { color: 'rgba(255,255,255,0.88)' }
                  : { color: THEME.colors.brand },
              ]}
            >
              {parsed.replyTo.senderName}
            </Text>
            <Text
              style={[
                styles.quoteSnippet,
                isMe
                  ? { color: 'rgba(255,255,255,0.75)' }
                  : { color: THEME.colors.inkSecondary },
              ]}
              numberOfLines={2}
            >
              {parsed.replyTo.snippet}
            </Text>
          </View>
        ) : null}

        {parsed.body ? (
          parsed.isWhisper ? (
            <Pressable
              onPressIn={() =>
                setRevealedWhispers((prev) => ({ ...prev, [item.id]: true }))
              }
              onPressOut={() =>
                setRevealedWhispers((prev) => ({ ...prev, [item.id]: false }))
              }
              style={[
                styles.whisperBox,
                isMe ? styles.whisperBoxRight : styles.whisperBoxLeft,
              ]}
            >
              {whisperRevealed ? (
                <Text
                  style={[
                    styles.bubbleText,
                    isMe ? styles.bubbleTextRight : styles.bubbleTextLeft,
                  ]}
                >
                  {parsed.body}
                </Text>
              ) : (
                <View style={styles.whisperHiddenRow}>
                  <EyeOff
                    size={13}
                    color={
                      isMe ? 'rgba(255,255,255,0.85)' : THEME.colors.brand
                    }
                  />
                  <Text
                    style={[
                      styles.whisperHiddenText,
                      isMe
                        ? { color: 'rgba(255,255,255,0.9)' }
                        : { color: THEME.colors.brand },
                    ]}
                  >
                    Whisper — hold softly to read
                  </Text>
                </View>
              )}
            </Pressable>
          ) : (
            <Text
              style={[
                styles.bubbleText,
                isMe ? styles.bubbleTextRight : styles.bubbleTextLeft,
              ]}
            >
              {parsed.body}
            </Text>
          )
        ) : null}

        {imageUri ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() =>
              setViewingImage({
                uri: imageUri,
                senderName: isMe ? 'You' : me?.partner_name || 'Partner',
                createdAt: item.created_at,
              })
            }
            onLongPress={() => setSelectedMsgForReaction(item)}
            style={styles.chatImageWrap}
          >
            <Image
              source={{ uri: imageUri }}
              style={styles.chatImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={180}
            />
          </TouchableOpacity>
        ) : null}

        {item.audioUrl || item.audio_url ? (
          <View style={styles.audioRow}>
            <TouchableOpacity
              onPress={() =>
                togglePlayAudio(item.id, item.audioUrl || item.audio_url)
              }
              style={[
                styles.audioPlayBtn,
                isMe && { backgroundColor: '#FFFFFF' },
              ]}
            >
              {playingAudioId === item.id ? (
                <Pause
                  size={14}
                  color={isMe ? THEME.colors.brand : '#FFFFFF'}
                />
              ) : (
                <Play
                  size={14}
                  color={isMe ? THEME.colors.brand : '#FFFFFF'}
                />
              )}
            </TouchableOpacity>
            <View style={styles.waveformContainer}>
              {[5, 12, 8, 16, 20, 14, 17, 10, 19, 14, 8, 13, 6].map(
                (barHeight, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.waveformBar,
                      { height: barHeight },
                      isMe ? styles.waveformBarMe : styles.waveformBarOther,
                    ]}
                  />
                )
              )}
            </View>
            <Text
              style={[
                styles.audioDuration,
                isMe
                  ? { color: '#FFFFFF' }
                  : { color: THEME.colors.inkSecondary },
              ]}
            >
              {item.audio_duration || item.audioDuration || 0}s
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <Text
            style={[
              styles.timeText,
              isMe ? styles.timeTextRight : styles.timeTextLeft,
            ]}
          >
            {formatMsgTime(item.created_at)}
          </Text>
          {isMe ? (
            item.is_read ? (
              <CheckCheck
                size={11}
                color="rgba(255, 255, 255, 0.78)"
                style={{ marginLeft: 4 }}
              />
            ) : (
              <Check
                size={11}
                color="rgba(255, 255, 255, 0.58)"
                style={{ marginLeft: 4 }}
              />
            )
          ) : null}
        </View>
      </>
    );

    return (
      <TouchableOpacity
        activeOpacity={0.92}
        onLongPress={() => setSelectedMsgForReaction(item)}
        style={[styles.msgRow, isMe ? styles.msgRowRight : styles.msgRowLeft]}
      >
        {isMe ? (
          <LinearGradient
            colors={THEME.gradients.chatMe}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.bubbleRight]}
          >
            {bubbleInner}
          </LinearGradient>
        ) : (
          <View style={[styles.bubble, styles.bubbleLeft]}>{bubbleInner}</View>
        )}

        {item.reactions && item.reactions.length > 0 && (
          <View
            style={[
              styles.reactionPill,
              isMe ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' },
            ]}
          >
            {item.reactions.map((r: any, idx: number) => (
              <View key={`${r.emoji}-${idx}`} style={styles.reactionIconItem}>
                {renderReactionIcon(r.emoji, 11)}
              </View>
            ))}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const partnerInitial =
    me?.partner_name?.trim()?.charAt(0)?.toUpperCase() || 'P';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      {/* Flush Architectural Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerRow}>
          <View style={styles.headerAvatar}>
            {me?.partner_avatar ? (
              <Image
                source={{ uri: me.partner_avatar }}
                style={styles.headerAvatarImg}
              />
            ) : (
              <Text style={styles.headerAvatarLetter}>{partnerInitial}</Text>
            )}
          </View>
          <View>
            <Text style={styles.headerTitle}>
              {me?.partner_name || 'Partner'}
            </Text>
            <View style={styles.headerStatusRow}>
              {partnerTyping ? (
                <Text
                  style={[
                    styles.headerSubtitle,
                    { color: THEME.colors.brand, fontWeight: '600' },
                  ]}
                >
                  {me?.partner_name || 'Partner'} is writing...
                </Text>
              ) : me?.partner_id && me?.partner_public_key ? (
                <>
                  <Lock
                    size={10.5}
                    color={THEME.colors.success}
                    strokeWidth={2.2}
                  />
                  <Text
                    style={[
                      styles.headerSubtitle,
                      { color: THEME.colors.success },
                    ]}
                  >
                    End-to-end encrypted
                  </Text>
                </>
              ) : (
                <>
                  <View
                    style={[
                      styles.headerStatusDot,
                      {
                        backgroundColor: me?.partner_id
                          ? THEME.colors.success
                          : THEME.colors.inkMuted,
                      },
                    ]}
                  />
                  <Text style={styles.headerSubtitle}>
                    {me?.partner_id ? 'Connected' : 'Not paired'}
                  </Text>
                </>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Unpaired Prompt or Message List */}
      {!me?.partner_id ? (
        <View style={styles.unpairedWrap}>
          <View style={styles.unpairedCard}>
            <View style={styles.unpairedIcon}>
              <Link2 size={22} color={THEME.colors.ink} strokeWidth={1.85} />
            </View>
            <Text style={styles.unpairedTitle}>Connect with your partner</Text>
            <Text style={styles.unpairedBody}>
              Once paired, private messages, photos, and voice notes will sync
              here.
            </Text>
            <TouchableOpacity
              style={styles.pairBtn}
              onPress={() =>
                router.push({ pathname: '/auth' as any, params: { step: 'pair' } })
              }
              activeOpacity={0.85}
            >
              <Text style={styles.pairBtnText}>Pair now</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            flatListRef.current?.scrollToEnd({ animated: true })
          }
          ListHeaderComponent={
            <View style={styles.intimacyBanner}>
              <Heart
                size={11}
                color={THEME.colors.brand}
                fill={THEME.colors.brand}
              />
              <Text style={styles.intimacyBannerText}>
                Private · Kept between the two of you
              </Text>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={styles.emptyChatTitle}>
                Start a conversation with {me?.partner_name || 'your partner'}
              </Text>
              <Text style={styles.emptyChatSub}>
                Send a message, photo, or voice note below.
              </Text>
            </View>
          }
        />
      )}

      {replyTo ? (
        <View style={styles.replyBanner}>
          <View style={styles.replyBannerAccent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.replyBannerAuthor}>
              Replying to {replyTo.senderName}
            </Text>
            <Text style={styles.replyBannerSnippet} numberOfLines={1}>
              {replyTo.snippet}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyTo(null)} hitSlop={8}>
            <X size={15} color={THEME.colors.inkSecondary} />
          </TouchableOpacity>
        </View>
      ) : null}

      {whisperMode ? (
        <View style={styles.whisperBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <EyeOff size={13} color={THEME.colors.brand} />
            <Text style={styles.whisperBannerText}>
              Whisper mode — partner holds to read
            </Text>
          </View>
          <TouchableOpacity onPress={() => setWhisperMode(false)} hitSlop={8}>
            <X size={14} color={THEME.colors.brand} />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Floating Porcelain Composer */}
      <View
        style={[
          styles.composerOuter,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <View style={styles.composerBar}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handlePickImage}
            disabled={uploadingImage || isRecording || !me?.partner_id}
          >
            {uploadingImage ? (
              <ActivityIndicator size="small" color={THEME.colors.ink} />
            ) : (
              <ImageIcon
                size={19}
                color={THEME.colors.inkSecondary}
                strokeWidth={1.85}
              />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.iconBtn,
              whisperMode && { backgroundColor: THEME.colors.accentSoft },
            ]}
            onPress={() => setWhisperMode((w) => !w)}
            disabled={isRecording || !me?.partner_id}
            accessibilityLabel="Toggle whisper mode"
          >
            <EyeOff
              size={18}
              color={
                whisperMode ? THEME.colors.brand : THEME.colors.inkSecondary
              }
              strokeWidth={1.85}
            />
          </TouchableOpacity>

          {isRecording ? (
            <View style={styles.recordingIndicator}>
              <Text style={styles.recordingText}>
                Recording {recordingSeconds}s
              </Text>
              <TouchableOpacity onPress={stopRecording} style={styles.stopRecBtn}>
                <Check size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <TextInput
              style={styles.textInput}
              placeholder={
                whisperMode
                  ? 'Write a whisper...'
                  : `Message ${me?.partner_name || 'partner'}...`
              }
              placeholderTextColor={THEME.colors.inkMuted}
              value={inputText}
              onChangeText={handleInputChange}
              multiline
              editable={!!me?.partner_id}
            />
          )}

          {inputText.trim().length > 0 ? (
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={handleSendText}
              activeOpacity={0.85}
            >
              <Send size={15} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.iconBtn,
                isRecording && { backgroundColor: THEME.colors.dangerSoft },
              ]}
              onPress={isRecording ? stopRecording : startRecording}
              disabled={!me?.partner_id}
            >
              <Mic
                size={19}
                color={
                  isRecording ? THEME.colors.danger : THEME.colors.inkSecondary
                }
                strokeWidth={1.85}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Vector Reaction Modal */}
      <Modal
        visible={!!selectedMsgForReaction}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMsgForReaction(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedMsgForReaction(null)}
        >
          <View style={styles.reactionModalCard}>
            <View style={styles.reactionPicker}>
              {REACTION_OPTIONS.map(({ key, Icon, color, fill }) => (
                <TouchableOpacity
                  key={key}
                  style={styles.reactionPickBtn}
                  onPress={() => handleAddReaction(key)}
                  activeOpacity={0.75}
                >
                  <Icon size={20} color={color} fill={fill} strokeWidth={1.9} />
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.msgActionRow}>
              <TouchableOpacity
                style={styles.msgActionBtn}
                onPress={handleReplyFromModal}
                activeOpacity={0.8}
              >
                <Reply size={14} color={THEME.colors.ink} />
                <Text style={styles.msgActionText}>Reply</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.msgActionBtn}
                onPress={() => handleAddReaction('bookmark')}
                activeOpacity={0.8}
              >
                <Bookmark size={14} color={THEME.colors.brand} />
                <Text style={styles.msgActionText}>Keep</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Full-Screen Photo Lightbox Modal */}
      <Modal
        visible={!!viewingImage}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingImage(null)}
      >
        <View style={styles.lightboxBackdrop}>
          <View
            style={[
              styles.lightboxHeader,
              { paddingTop: Math.max(insets.top, 14) },
            ]}
          >
            <View>
              <Text style={styles.lightboxAuthor}>
                {viewingImage?.senderName || 'Shared Photo'}
              </Text>
              {viewingImage?.createdAt ? (
                <Text style={styles.lightboxTime}>
                  {formatMsgTime(viewingImage.createdAt)}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.lightboxCloseBtn}
              onPress={() => setViewingImage(null)}
              activeOpacity={0.8}
            >
              <X size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <Pressable
            style={styles.lightboxStage}
            onPress={() => setViewingImage(null)}
          >
            {viewingImage?.uri ? (
              <Image
                source={{ uri: viewingImage.uri }}
                style={styles.lightboxImg}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            ) : null}
          </Pressable>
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
    backgroundColor: THEME.colors.surface,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerAvatarImg: {
    width: 38,
    height: 38,
  },
  headerAvatarLetter: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.2,
  },
  headerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  headerStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  headerSubtitle: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    fontWeight: '500',
  },
  unpairedWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  unpairedCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 26,
    alignItems: 'center',
    ...THEME.shadow.card,
  },
  unpairedIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  unpairedTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  unpairedBody: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  pairBtn: {
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: THEME.radii.pill,
  },
  pairBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexGrow: 1,
  },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyChatTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  emptyChatSub: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    marginTop: 4,
  },
  msgRow: {
    marginBottom: 12,
    maxWidth: '82%',
  },
  msgRowLeft: {
    alignSelf: 'flex-start',
  },
  msgRowRight: {
    alignSelf: 'flex-end',
  },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  bubbleLeft: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderBottomLeftRadius: 6,
    ...THEME.shadow.card,
  },
  bubbleRight: {
    backgroundColor: THEME.colors.brand,
    borderBottomRightRadius: 6,
    ...THEME.shadow.card,
  },
  bubbleText: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  bubbleTextLeft: {
    color: THEME.colors.ink,
  },
  bubbleTextRight: {
    color: '#FFFFFF',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  timeText: {
    fontSize: 10,
  },
  timeTextLeft: {
    color: THEME.colors.inkMuted,
  },
  timeTextRight: {
    color: 'rgba(255, 255, 255, 0.65)',
  },
  chatImage: {
    width: 210,
    height: 156,
    borderRadius: 12,
    marginTop: 4,
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  audioPlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  audioDuration: {
    fontSize: 12,
    fontWeight: '600',
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginRight: 10,
    height: 22,
  },
  waveformBar: {
    width: 2.5,
    borderRadius: 1.5,
  },
  waveformBarMe: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  waveformBarOther: {
    backgroundColor: 'rgba(20, 20, 19, 0.25)',
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: -6,
    zIndex: 2,
    ...THEME.shadow.card,
  },
  reactionIconItem: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerOuter: {
    backgroundColor: 'transparent',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: 28,
    paddingHorizontal: 8,
    paddingVertical: 5,
    ...THEME.shadow.elevated,
  },
  iconBtn: {
    padding: 8,
    borderRadius: 18,
  },
  textInput: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingHorizontal: 8,
    paddingVertical: 7,
    maxHeight: 100,
    fontSize: 14.5,
    color: THEME.colors.ink,
    marginHorizontal: 4,
  },
  sendBtn: {
    backgroundColor: THEME.colors.brand,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordingIndicator: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.colors.dangerSoft,
    borderRadius: THEME.radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 8,
  },
  recordingText: {
    fontSize: 13,
    color: THEME.colors.danger,
    fontWeight: '600',
  },
  stopRecBtn: {
    backgroundColor: THEME.colors.danger,
    borderRadius: 14,
    padding: 5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 19, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionPicker: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
    gap: 6,
    ...THEME.shadow.elevated,
  },
  reactionPickBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: THEME.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionModalCard: {
    alignItems: 'center',
    gap: 10,
  },
  msgActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  msgActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: THEME.radii.pill,
    ...THEME.shadow.card,
  },
  msgActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  quoteBox: {
    borderLeftWidth: 2,
    paddingLeft: 8,
    marginBottom: 6,
  },
  quoteBoxLeft: {
    borderLeftColor: THEME.colors.brand,
  },
  quoteBoxRight: {
    borderLeftColor: 'rgba(255, 255, 255, 0.65)',
  },
  quoteAuthor: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  quoteSnippet: {
    fontSize: 12,
    marginTop: 1,
  },
  whisperBox: {
    borderRadius: 10,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  whisperBoxLeft: {
    backgroundColor: THEME.colors.surfaceWarm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  whisperBoxRight: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  whisperHiddenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  whisperHiddenText: {
    fontFamily: THEME.fonts.serif,
    fontSize: 13.5,
    fontWeight: '500',
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  replyBannerAccent: {
    width: 3,
    height: 28,
    borderRadius: 2,
    backgroundColor: THEME.colors.brand,
  },
  replyBannerAuthor: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.brand,
  },
  replyBannerSnippet: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
  },
  whisperBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.colors.accentSoft,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  whisperBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  intimacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'center',
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: THEME.radii.pill,
    marginBottom: 14,
  },
  intimacyBannerText: {
    fontFamily: THEME.fonts.serif,
    fontStyle: 'italic',
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
  },
  chatImageWrap: {
    marginTop: 4,
    borderRadius: 12,
    overflow: 'hidden',
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 11, 15, 0.95)',
  },
  lightboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  lightboxAuthor: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  lightboxTime: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: 2,
  },
  lightboxCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  lightboxImg: {
    width: '100%',
    height: '100%',
  },
});
