import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  StyleSheet,
  Animated,
  TextInput,
  Pressable,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../../utils/storage';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow, format, differenceInDays } from 'date-fns';
import {
  Heart,
  CalendarDays,
  Send,
  Plus,
  Camera,
  Lock,
  ChevronRight,
  Link2,
  Layers,
  Coffee,
  Sun,
  Moon,
  Cloud,
  Briefcase,
  MessageSquare,
  PenTool,
  ListChecks,
  Check,
  Flame,
  Trash2,
  X,
} from 'lucide-react-native';
import { Calendar } from 'react-native-calendars';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  apiGetMe,
  apiGetPartnerStatus,
  apiSendPing,
  apiGetPings,
  apiGetAnswers,
  apiSubmitAnswer,
  apiUpdateMood,
  apiSendMessage,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import {
  NEED_TODAY_OPTIONS,
  computeDailyCompletionSummary,
  getLocalDateKey,
} from '../../lib/engagement/streaks';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../lib/supabase/client';
import { syncWidgetState } from '../../lib/widgets/widgetBridge';
import { useReunionStore } from '../../stores/useReunionStore';
import { useDemoStore } from '../../stores/useDemoStore';
import { useEngagementStore } from '../../stores/useEngagementStore';
import { getTodaysQuestion, getTodayDateKey } from '../../data/questions';
import { THEME } from '../../constants/theme';
import { stripEmojis } from '../../utils/demoUser';
import { showToast } from '../../components/ui/Toast';
import { DoodlePreview, isDoodlePayload } from '../../components/DoodleCanvas';
import {
  computeCityDistanceKm,
  computeReunionProgress,
  formatDistanceKm,
  getDailyRitualInfo,
  getNextMilestone,
  getPartnerSkyRhythm,
} from '../../utils/coupleMetrics';

const TODAY_QUESTION = getTodaysQuestion();
const TODAY_DATE = getTodayDateKey();

const MOODS = [
  { label: 'Relaxed', Icon: Coffee },
  { label: 'Missing you', Icon: Heart },
  { label: 'Good mood', Icon: Sun },
  { label: 'Tired', Icon: Moon },
  { label: 'Need comfort', Icon: Cloud },
  { label: 'Focused', Icon: Briefcase },
] as const;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [pingPressed, setPingPressed] = useState(false);
  const [isHoldingHeart, setIsHoldingHeart] = useState(false);
  const [answerInput, setAnswerInput] = useState('');
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [localAnswer, setLocalAnswer] = useState<any>(null);
  const [localPings, setLocalPings] = useState<any[]>([]);
  const [myMood, setMyMood] = useState<string | null>(null);
  const [ritualInput, setRitualInput] = useState('');
  const [ritualSending, setRitualSending] = useState(false);
  const [ritualSentKey, setRitualSentKey] = useState<string | null>(null);

  const [showCountdownModal, setShowCountdownModal] = useState(false);
  const [countdownTitle, setCountdownTitle] = useState('');
  const [countdownCategory, setCountdownCategory] = useState('Trip');
  const [countdownDateStr, setCountdownDateStr] = useState('');
  const [savingCountdown, setSavingCountdown] = useState(false);

  const heartScale = useRef(new Animated.Value(1)).current;
  const ambientBeatScale = useRef(new Animated.Value(1)).current;
  const rippleScale = useRef(new Animated.Value(1)).current;
  const rippleOpacity = useRef(new Animated.Value(0)).current;
  const holdIntervalRef = useRef<any>(null);
  const holdingRef = useRef(false);

  const demoMoments = useDemoStore((state) => state.moments);
  const demoPings = useDemoStore((state) => state.pings);
  const demoMyAnswer = useDemoStore((state) => state.myAnswer);
  const demoPartnerAnswer = useDemoStore((state) => state.partnerAnswer);
  const demoStreak = useDemoStore((state) => state.coupleStreak);
  const demoCheckins = useDemoStore((state) => state.dailyCheckins);
  const demoCountdowns = useDemoStore((state) => state.countdowns);
  const demoLikedPostIds = useDemoStore((state) => state.likedPostIds);
  const demoNeedToday = useDemoStore((state) => state.needToday);
  const demoLoveLanguage = useDemoStore((state) => state.loveLanguage);
  const demoPartnerNeedToday = useDemoStore((state) => state.partnerNeedToday);
  const demoPartnerLoveLanguage = useDemoStore(
    (state) => state.partnerLoveLanguage
  );
  const addDemoPing = useDemoStore((state) => state.addPing);
  const addDemoMessage = useDemoStore((state) => state.addMessage);
  const setDemoMyAnswer = useDemoStore((state) => state.setMyAnswer);
  const toggleDemoPostLike = useDemoStore((state) => state.togglePostLike);
  const recordDemoCheckin = useDemoStore((state) => state.recordDailyCheckin);
  const setDemoNeedToday = useDemoStore((state) => state.setNeedToday);
  const addDemoCountdown = useDemoStore((state) => state.addCountdown);
  const deleteDemoCountdown = useDemoStore((state) => state.deleteCountdown);

  const engStreak = useEngagementStore((state) => state.streak);
  const engCheckins = useEngagementStore((state) => state.checkins);
  const engCountdowns = useEngagementStore((state) => state.countdowns);
  const engLikedMap = useEngagementStore((state) => state.likedPostIds);
  const engNeedToday = useEngagementStore((state) => state.needToday);
  const engLoveLanguage = useEngagementStore((state) => state.loveLanguage);
  const hydrateEngagement = useEngagementStore((state) => state.hydrate);
  const syncEngagementProfile = useEngagementStore(
    (state) => state.syncFromProfile
  );
  const seedLikedPostsFromFeed = useEngagementStore(
    (state) => state.seedLikedPostsFromFeed
  );
  const toggleEngagementPostLike = useEngagementStore(
    (state) => state.togglePostLike
  );
  const recordEngagementCheckin = useEngagementStore(
    (state) => state.recordRitualCheckin
  );
  const updateEngagementNeedToday = useEngagementStore(
    (state) => state.updateNeedToday
  );
  const addEngagementCountdown = useEngagementStore(
    (state) => state.addCountdown
  );
  const deleteEngagementCountdown = useEngagementStore(
    (state) => state.deleteCountdown
  );

  const loadStoredUser = useCallback(async () => {
    const stored = await SecureStore.getItemAsync('couple_app_user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setCurrentUser(parsed);
        if (parsed.mood) {
          setMyMood(stripEmojis(parsed.mood));
        }
      } catch {
        // ignore parse errors
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStoredUser();
    }, [loadStoredUser])
  );

  useEffect(() => {
    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ambientBeatScale, {
          toValue: 1.07,
          duration: 1800,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(ambientBeatScale, {
          toValue: 1,
          duration: 1800,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    breathLoop.start();
    return () => {
      breathLoop.stop();
      if (holdIntervalRef.current) {
        clearInterval(holdIntervalRef.current);
      }
    };
  }, [ambientBeatScale]);

  const isDemo = currentUser?.id === 'demo-user-1';

  // Fetch my profile (and partner info)
  const {
    data: me,
    refetch: refetchMe,
    isRefetching,
  } = useQuery({
    queryKey: ['me', currentUser?.id],
    queryFn: () => apiGetMe(currentUser.id),
    enabled: !!currentUser?.id && !isDemo,
    refetchInterval: 10000,
  });

  const profile = me || currentUser;

  useEffect(() => {
    if (profile?.mood) {
      setMyMood(stripEmojis(profile.mood));
    }
    if (profile && !isDemo) {
      syncEngagementProfile(profile);
    }
  }, [profile, isDemo, syncEngagementProfile]);

  useEffect(() => {
    if (profile?.id && !isDemo) {
      hydrateEngagement(profile.id, profile?.partner_id);
    }
  }, [profile?.id, profile?.partner_id, isDemo, hydrateEngagement]);

  // Fetch partner's status feed & uploaded photos
  const { data: partnerStatuses = [], refetch: refetchStatuses } = useQuery({
    queryKey: ['partnerStatus', profile?.partner_id],
    queryFn: () =>
      profile?.partner_id ? apiGetPartnerStatus(profile.partner_id) : [],
    enabled: !!profile?.partner_id && !isDemo,
    refetchInterval: 8000,
  });

  useEffect(() => {
    if (!isDemo && currentUser?.id && partnerStatuses.length > 0) {
      seedLikedPostsFromFeed(partnerStatuses, currentUser.id);
    }
  }, [isDemo, currentUser?.id, partnerStatuses, seedLikedPostsFromFeed]);

  // Fetch recent pings
  const { data: serverPings = [], refetch: refetchPings } = useQuery({
    queryKey: ['pings', currentUser?.id],
    queryFn: () => (currentUser?.id ? apiGetPings(currentUser.id) : []),
    enabled: !!currentUser?.id && !isDemo,
    refetchInterval: 5000,
  });

  const pings = isDemo
    ? demoPings
    : serverPings.length > 0
      ? serverPings
      : localPings;

  // Fetch today's answers
  const { data: serverAnswers = [], refetch: refetchAnswers } = useQuery({
    queryKey: [
      'dailyAnswers',
      TODAY_DATE,
      currentUser?.id,
      profile?.partner_id,
      profile?.partner_public_key,
    ],
    queryFn: () =>
      currentUser?.id
        ? apiGetAnswers(
            TODAY_DATE,
            currentUser.id,
            profile?.partner_id || undefined,
            profile?.partner_public_key || undefined
          )
        : [],
    enabled: !!currentUser?.id && !isDemo,
  });

  const answers = useMemo(() => {
    if (
      localAnswer &&
      !serverAnswers.some((a: any) => a.user_id === currentUser?.id)
    ) {
      return [...serverAnswers, localAnswer];
    }
    return serverAnswers;
  }, [serverAnswers, localAnswer, currentUser?.id]);

  const myAnswer = useMemo(
    () =>
      isDemo
        ? demoMyAnswer
        : answers.find((a: any) => a.user_id === currentUser?.id),
    [isDemo, demoMyAnswer, answers, currentUser?.id]
  );

  const partnerAnswer = useMemo(
    () =>
      isDemo
        ? demoPartnerAnswer
        : answers.find((a: any) => a.user_id === profile?.partner_id),
    [isDemo, demoPartnerAnswer, answers, profile?.partner_id]
  );

  const feedStatuses = isDemo ? demoMoments : partnerStatuses;

  const latestFeaturedPost = useMemo(() => {
    const withPhoto = feedStatuses.find((s: any) => !!s.image_url);
    if (withPhoto) return withPhoto;
    return feedStatuses.length > 0 ? feedStatuses[0] : null;
  }, [feedStatuses]);

  const remainingPosts = useMemo(() => {
    if (!latestFeaturedPost) return [];
    return feedStatuses.filter((s: any) => s.id !== latestFeaturedPost.id);
  }, [feedStatuses, latestFeaturedPost]);

  // Zustand reunion, anniversary, and last-seen date sync
  const storeReunionDate = useReunionStore((state) => state.reunionDate);
  const setStoreReunionDate = useReunionStore((state) => state.setReunionDate);
  const storeAnniversaryDate = useReunionStore((state) => state.anniversaryDate);
  const setStoreAnniversaryDate = useReunionStore(
    (state) => state.setAnniversaryDate
  );
  const storeLastSeenAt = useReunionStore((state) => state.lastSeenTogetherAt);
  const setStoreLastSeenAt = useReunionStore(
    (state) => state.setLastSeenTogetherAt
  );

  useEffect(() => {
    if (profile?.reunion_date && storeReunionDate === null) {
      setStoreReunionDate(profile.reunion_date);
    }
  }, [profile?.reunion_date, storeReunionDate, setStoreReunionDate]);

  useEffect(() => {
    if (profile?.anniversary_date && storeAnniversaryDate === null) {
      setStoreAnniversaryDate(profile.anniversary_date);
    }
  }, [
    profile?.anniversary_date,
    storeAnniversaryDate,
    setStoreAnniversaryDate,
  ]);

  useEffect(() => {
    if (profile?.last_seen_together_at && storeLastSeenAt === null) {
      setStoreLastSeenAt(profile.last_seen_together_at);
    }
  }, [profile?.last_seen_together_at, storeLastSeenAt, setStoreLastSeenAt]);

  const activeReunionDate =
    storeReunionDate !== null
      ? storeReunionDate || null
      : profile?.reunion_date || null;

  const activeAnniversaryDate =
    storeAnniversaryDate !== null
      ? storeAnniversaryDate || null
      : profile?.anniversary_date || null;

  const activeLastSeenAt =
    storeLastSeenAt !== null
      ? storeLastSeenAt || null
      : profile?.last_seen_together_at || null;

  const useNativeDriver = Platform.OS !== 'web';

  const triggerHeartbeatPulseAnim = () => {
    rippleScale.setValue(0.9);
    rippleOpacity.setValue(0.45);
    Animated.parallel([
      Animated.timing(rippleScale, {
        toValue: 1.55,
        duration: 580,
        useNativeDriver,
      }),
      Animated.timing(rippleOpacity, {
        toValue: 0,
        duration: 580,
        useNativeDriver,
      }),
      Animated.sequence([
        Animated.timing(heartScale, {
          toValue: 0.92,
          duration: 100,
          useNativeDriver,
        }),
        Animated.timing(heartScale, {
          toValue: 1.08,
          duration: 140,
          useNativeDriver,
        }),
        Animated.timing(heartScale, {
          toValue: 1,
          duration: 160,
          useNativeDriver,
        }),
      ]),
    ]).start();
  };

  const handleHeartPressIn = () => {
    holdingRef.current = true;
    setIsHoldingHeart(true);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    triggerHeartbeatPulseAnim();

    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    holdIntervalRef.current = setInterval(() => {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        setTimeout(() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        }, 140);
      }
      triggerHeartbeatPulseAnim();
    }, 700);
  };

  const handleHeartPressOut = async () => {
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHoldingHeart(false);
    await handleSendPing();
  };

  const handleSendPing = async () => {
    if (!profile?.partner_id) {
      showToast('Connect with your partner before sending a heartbeat.', 'info');
      return;
    }

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }
    setPingPressed(true);
    triggerHeartbeatPulseAnim();

    const newPing = {
      id: `ping-${Date.now()}`,
      sender_id: currentUser?.id || 'demo-user-1',
      receiver_id: profile.partner_id,
      created_at: new Date().toISOString(),
    };

    if (isDemo) {
      addDemoPing(newPing);
      recordDemoCheckin({ ritualType: 'heartbeat', mood: myMood });
    } else {
      setLocalPings((prev) => [newPing, ...prev]);
      recordEngagementCheckin({
        userId: currentUser.id,
        partnerId: profile.partner_id,
        ritualType: 'heartbeat',
        mood: myMood,
        senderName: profile?.name || currentUser?.name,
      }).catch(() => {});
    }

    showToast('Heartbeat sent', 'love');

    try {
      if (!isDemo) {
        await apiSendPing(
          currentUser.id,
          profile.partner_id,
          profile?.name || currentUser?.name
        );
        refetchPings();
      }
    } catch {
      // keep optimistic pulse feedback
    } finally {
      setTimeout(() => setPingPressed(false), 1800);
    }
  };

  const handleSelectMood = async (mood: string) => {
    if (!currentUser?.id) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setMyMood(mood);

    try {
      if (!isDemo) {
        await apiUpdateMood(
          currentUser.id,
          mood,
          profile?.partner_id || undefined,
          profile?.name || currentUser?.name
        );
      }
      const updatedUser = { ...currentUser, mood };
      setCurrentUser(updatedUser);
      await SecureStore.setItemAsync('couple_app_user', JSON.stringify(updatedUser));
      showToast('Status updated', 'info');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  const handleSelectNeedToday = async (need: string) => {
    if (!currentUser?.id) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    try {
      if (isDemo) {
        setDemoNeedToday(need);
      } else {
        await updateEngagementNeedToday(
          currentUser.id,
          need,
          profile?.partner_id,
          profile?.name || currentUser?.name
        );
      }
      const updatedUser = { ...currentUser, need_today: need };
      setCurrentUser(updatedUser);
      await SecureStore.setItemAsync(
        'couple_app_user',
        JSON.stringify(updatedUser)
      ).catch(() => {});
      showToast(`Shared: ${need}`, 'love');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  const handleAnswerSubmit = async () => {
    if (!answerInput.trim() || !currentUser?.id || submittingAnswer) return;
    const text = answerInput.trim();
    setSubmittingAnswer(true);
    try {
      if (isDemo) {
        setDemoMyAnswer({ user_id: currentUser.id, answer_text: text });
        recordDemoCheckin({ ritualType: 'prompt', mood: myMood });
        setAnswerInput('');
        showToast('Reply recorded', 'success');
        return;
      }
      await apiSubmitAnswer(
        currentUser.id,
        profile?.partner_id || undefined,
        text,
        TODAY_DATE,
        TODAY_QUESTION.id,
        profile?.partner_public_key || undefined
      );
      recordEngagementCheckin({
        userId: currentUser.id,
        partnerId: profile?.partner_id,
        ritualType: 'prompt',
        mood: myMood,
        senderName: profile?.name || currentUser?.name,
      }).catch(() => {});
      setLocalAnswer({ user_id: currentUser.id, answer_text: text });
      setAnswerInput('');
      refetchAnswers();
      showToast('Reply recorded', 'success');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const isPostLiked = useCallback(
    (postId: string) =>
      isDemo
        ? demoLikedPostIds.includes(postId)
        : Boolean(engLikedMap[postId]),
    [isDemo, demoLikedPostIds, engLikedMap]
  );

  const handleLikePost = async (postId: string) => {
    if (!currentUser?.id) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    if (isDemo) {
      toggleDemoPostLike(postId, currentUser.id);
      return;
    }
    try {
      await toggleEngagementPostLike({
        postId,
        userId: currentUser.id,
        partnerId: profile?.partner_id,
        senderName: profile?.name || currentUser?.name,
      });
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  // Live clock
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  const formatTzTime = (tz?: string | null) => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz || 'UTC',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(now);
    } catch {
      return '--:--';
    }
  };

  const daysUntilReunion = useMemo(() => {
    if (!activeReunionDate) return null;
    const target = new Date(activeReunionDate);
    if (isNaN(target.getTime())) return null;
    const diff = differenceInDays(target, new Date());
    return diff >= 0 ? diff : 0;
  }, [activeReunionDate]);

  const formattedReunionDate = useMemo(() => {
    if (!activeReunionDate) return null;
    try {
      return format(new Date(activeReunionDate), 'MMM d, yyyy');
    } catch {
      return null;
    }
  }, [activeReunionDate]);

  const daysTogether = useMemo(() => {
    if (!activeAnniversaryDate) return null;
    const start = new Date(activeAnniversaryDate);
    if (isNaN(start.getTime())) return null;
    const diff = differenceInDays(new Date(), start);
    return diff >= 0 ? diff : 0;
  }, [activeAnniversaryDate]);

  const togetherSubtext = useMemo(() => {
    if (daysTogether === null || !activeAnniversaryDate) return null;
    try {
      const years = Math.floor(daysTogether / 365);
      const months = Math.floor((daysTogether % 365) / 30);
      if (years > 0) {
        return months > 0
          ? `${years} yr, ${months} mo`
          : `${years} ${years === 1 ? 'year' : 'years'}`;
      }
      if (months > 0) {
        return `${months} ${months === 1 ? 'month' : 'months'}`;
      }
      return `Since ${format(new Date(activeAnniversaryDate), 'MMM d')}`;
    } catch {
      return null;
    }
  }, [daysTogether, activeAnniversaryDate]);

  const cleanPartnerMood = stripEmojis(profile?.partner_mood);
  const myInitial = profile?.name?.trim()?.charAt(0)?.toUpperCase() || 'Y';
  const partnerInitial =
    profile?.partner_name?.trim()?.charAt(0)?.toUpperCase() || 'P';

  const greetingLine = useMemo(() => {
    const h = now.getHours();
    const part =
      h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const firstName = (profile?.name || currentUser?.name || '').trim().split(/\s+/)[0];
    return firstName ? `${part}, ${firstName}` : part;
  }, [now, profile?.name, currentUser?.name]);

  const partnerSky = useMemo(
    () => getPartnerSkyRhythm(profile?.partner_timezone, now),
    [profile?.partner_timezone, now]
  );

  const cityDistanceKm = useMemo(
    () => computeCityDistanceKm(profile?.home_city, profile?.partner_home_city),
    [profile?.home_city, profile?.partner_home_city]
  );

  const reunionProgress = useMemo(
    () => computeReunionProgress(activeLastSeenAt, activeReunionDate, now),
    [activeLastSeenAt, activeReunionDate, now]
  );

  const nextMilestone = useMemo(
    () => (daysTogether !== null ? getNextMilestone(daysTogether) : null),
    [daysTogether]
  );

  const ritualInfo = useMemo(() => getDailyRitualInfo(now), [now]);

  const activeStreak = isDemo ? demoStreak : engStreak;
  const activeCheckins = isDemo ? demoCheckins : engCheckins;
  const activeCountdowns = isDemo ? demoCountdowns : engCountdowns;
  const activeNeedToday = isDemo ? demoNeedToday : engNeedToday;
  const activeLoveLanguage = isDemo
    ? demoLoveLanguage
    : engLoveLanguage || profile?.love_language || null;
  const partnerNeedToday = isDemo
    ? demoPartnerNeedToday
    : profile?.partner_need_today || null;
  const partnerLoveLanguage = isDemo
    ? demoPartnerLoveLanguage
    : profile?.partner_love_language || null;

  const dailySummary = useMemo(
    () =>
      computeDailyCompletionSummary(
        activeCheckins,
        currentUser?.id || 'demo-user-1',
        profile?.partner_id,
        getLocalDateKey(now)
      ),
    [activeCheckins, currentUser?.id, profile?.partner_id, now]
  );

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
          partnerId: profile?.partner_id,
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
          profile?.partner_id
        );
      }
      showToast('Countdown removed', 'info');
    } catch (err) {
      showToast(formatAppError(err), 'error', 3600);
    }
  };

  const handleSendDailyRitual = async (customText?: string) => {
    if (!currentUser?.id || !profile?.partner_id || ritualSending) {
      if (!profile?.partner_id) {
        showToast('Pair with your partner to send a check-in.', 'info');
      }
      return;
    }
    const textToSend = (customText ?? ritualInput).trim() || ritualInfo.defaultText;
    setRitualSending(true);
    try {
      if (isDemo) {
        addDemoMessage({
          id: `demo-ritual-${Date.now()}`,
          sender_id: currentUser.id,
          receiver_id: profile.partner_id,
          text: textToSend,
          reactions: [{ emoji: 'heart', userId: currentUser.id }],
          is_read: false,
          created_at: new Date().toISOString(),
        });
        recordDemoCheckin({
          ritualType: ritualInfo.key,
          mood: myMood,
          needToday: activeNeedToday,
          note: textToSend,
        });
      } else {
        await apiSendMessage({
          senderId: currentUser.id,
          receiverId: profile.partner_id,
          text: textToSend,
          senderName: profile?.name || currentUser?.name,
          partnerPublicKey: profile?.partner_public_key,
        });
        await recordEngagementCheckin({
          userId: currentUser.id,
          partnerId: profile.partner_id,
          ritualType: ritualInfo.key,
          mood: myMood,
          needToday: activeNeedToday,
          note: textToSend,
          senderName: profile?.name || currentUser?.name,
        }).catch(() => {});
      }
      setRitualInput('');
      setRitualSentKey(ritualInfo.key);
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => {}
        );
      }
      showToast(`Sent to ${profile?.partner_name || 'partner'}`, 'love');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setRitualSending(false);
    }
  };

  // Keep native Home Screen Widgets synced automatically
  useEffect(() => {
    if (!currentUser?.id) return;
    const rawCaption = latestFeaturedPost?.text || null;
    const widgetCaption = isDoodlePayload(rawCaption)
      ? 'Handwritten note'
      : rawCaption;
    syncWidgetState({
      myName: profile?.name || currentUser?.name || 'You',
      myCity: profile?.home_city || '',
      partnerName: profile?.partner_name || 'Partner',
      partnerMood: cleanPartnerMood || '',
      partnerCity: profile?.partner_home_city || '',
      partnerTimezone: profile?.partner_timezone || 'UTC',
      distanceText: cityDistanceKm ? formatDistanceKm(cityDistanceKm) : null,
      anniversaryDate: activeAnniversaryDate,
      reunionDate: activeReunionDate,
      latestPhotoUrl: latestFeaturedPost?.image_url || null,
      latestPhotoCaption: widgetCaption,
      latestPhotoTime: latestFeaturedPost?.created_at || null,
      lastPulseTime: pings[0]?.created_at || null,
      isPaired: Boolean(profile?.partner_id),
      userId: isDemo ? null : currentUser.id,
      partnerId: isDemo ? null : profile?.partner_id || null,
      supabaseUrl: SUPABASE_URL,
      supabaseAnonKey: SUPABASE_ANON_KEY,
    });
  }, [
    currentUser?.id,
    currentUser?.name,
    isDemo,
    profile?.name,
    profile?.home_city,
    profile?.partner_id,
    profile?.partner_name,
    profile?.partner_home_city,
    profile?.partner_timezone,
    cleanPartnerMood,
    cityDistanceKm,
    activeAnniversaryDate,
    activeReunionDate,
    latestFeaturedPost?.image_url,
    latestFeaturedPost?.text,
    latestFeaturedPost?.created_at,
    pings,
  ]);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 42,
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              if (!isDemo) {
                refetchMe();
                refetchStatuses();
                refetchAnswers();
                refetchPings();
              }
            }}
            tintColor={THEME.colors.ink}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Personal Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greetingTitle}>{greetingLine}</Text>
            <Text style={styles.dateCaption}>
              {format(now, 'EEEE, MMM d')}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.shareMomentBtn}
            onPress={() => router.push('/publish' as any)}
            activeOpacity={0.85}
          >
            <Plus size={14} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.shareMomentBtnText}>Moment</Text>
          </TouchableOpacity>
        </View>

        {/* Romantic Sanctuary Hero Card */}
        <LinearGradient
          colors={THEME.gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          {profile?.partner_id ? (
            <>
              <View style={styles.sanctuaryTop}>
                <View style={styles.dualAvatarsLarge}>
                  <View style={styles.sanctuaryAvatar}>
                    {profile?.avatar_url ? (
                      <Image
                        source={{ uri: profile.avatar_url }}
                        style={styles.sanctuaryAvatarImg}
                      />
                    ) : (
                      <Text style={styles.sanctuaryAvatarLetter}>
                        {myInitial}
                      </Text>
                    )}
                  </View>
                  <Animated.View
                    style={[
                      styles.sanctuaryHeartJoin,
                      { transform: [{ scale: ambientBeatScale }] },
                    ]}
                  >
                    <Heart
                      size={12}
                      color="#FFFFFF"
                      fill="#FFFFFF"
                      strokeWidth={2}
                    />
                  </Animated.View>
                  <View
                    style={[
                      styles.sanctuaryAvatar,
                      styles.sanctuaryAvatarRight,
                    ]}
                  >
                    {profile?.partner_avatar ? (
                      <Image
                        source={{ uri: profile.partner_avatar }}
                        style={styles.sanctuaryAvatarImg}
                      />
                    ) : (
                      <Text style={styles.sanctuaryAvatarLetter}>
                        {partnerInitial}
                      </Text>
                    )}
                  </View>
                </View>

                <Text style={styles.sanctuaryCoupleTitle}>
                  {profile?.partner_name || 'Your Partner'}
                </Text>

                {cleanPartnerMood ? (
                  <View style={styles.sanctuaryMoodPill}>
                    <View style={styles.sanctuaryMoodDot} />
                    <Text style={styles.sanctuaryMoodText}>
                      {cleanPartnerMood}
                    </Text>
                  </View>
                ) : null}

                {partnerNeedToday || partnerLoveLanguage ? (
                  <View style={styles.partnerKeepsakeRow}>
                    {partnerNeedToday ? (
                      <View style={styles.partnerKeepsakePill}>
                        <Text style={styles.partnerKeepsakeText}>
                          Needs: {partnerNeedToday}
                        </Text>
                      </View>
                    ) : null}
                    {partnerLoveLanguage ? (
                      <View style={styles.partnerKeepsakePill}>
                        <Text style={styles.partnerKeepsakeText}>
                          {partnerLoveLanguage}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                <Text style={styles.sanctuaryPoetry}>
                  {cityDistanceKm
                    ? `${partnerSky.label} in ${profile?.partner_home_city || 'their sky'} · ${formatDistanceKm(cityDistanceKm)}`
                    : profile?.partner_home_city
                      ? `${partnerSky.label} in ${profile.partner_home_city} · ${formatTzTime(profile?.partner_timezone)}`
                      : `${partnerSky.label} where you are · With you always`}
                </Text>
              </View>

              {/* Soft Blush Keepsake Capsules (Days Together & Until Reunion) */}
              <View style={styles.keepsakeRow}>
                <TouchableOpacity
                  style={styles.keepsakePill}
                  onPress={() => router.push('/(tabs)/settings' as any)}
                  activeOpacity={0.78}
                >
                  {activeAnniversaryDate && daysTogether !== null ? (
                    <>
                      <Text style={styles.keepsakeNum}>{daysTogether}</Text>
                      <Text style={styles.keepsakeLabel}>
                        {daysTogether === 1 ? 'day together' : 'days together'}
                      </Text>
                      {togetherSubtext ? (
                        <Text style={styles.keepsakeSub}>{togetherSubtext}</Text>
                      ) : null}
                    </>
                  ) : (
                    <View style={styles.metricUnset}>
                      <CalendarDays size={14} color={THEME.colors.brand} />
                      <Text style={styles.metricUnsetText}>Set start date</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.keepsakePill}
                  onPress={() => router.push('/(tabs)/settings' as any)}
                  activeOpacity={0.78}
                >
                  {activeReunionDate && daysUntilReunion !== null ? (
                    <>
                      <Text
                        style={[
                          styles.keepsakeNum,
                          { color: THEME.colors.brand },
                        ]}
                      >
                        {daysUntilReunion}
                      </Text>
                      <Text style={styles.keepsakeLabel}>
                        {daysUntilReunion === 1
                          ? 'day until reunion'
                          : 'days until reunion'}
                      </Text>
                      {formattedReunionDate ? (
                        <Text style={styles.keepsakeSub}>
                          {formattedReunionDate}
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <View style={styles.metricUnset}>
                      <CalendarDays size={14} color={THEME.colors.brand} />
                      <Text style={styles.metricUnsetText}>Set reunion</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </View>

              {reunionProgress ? (
                <View style={styles.progressSection}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${reunionProgress.percent}%` as any },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressCaption}>
                    Until I hold you again · {reunionProgress.percent}%
                  </Text>
                </View>
              ) : null}

              {nextMilestone ? (
                <Text style={styles.milestoneNote}>
                  {nextMilestone.label} in {nextMilestone.daysRemaining}{' '}
                  {nextMilestone.daysRemaining === 1 ? 'day' : 'days'}
                </Text>
              ) : null}

              {/* Full-width Intimate Warmth Bar */}
              <View style={styles.warmthActionRow}>
                <Animated.View
                  style={{ flex: 1, transform: [{ scale: heartScale }] }}
                >
                  <Pressable
                    onPressIn={handleHeartPressIn}
                    onPressOut={handleHeartPressOut}
                    style={[
                      styles.warmthHoldBtn,
                      (isHoldingHeart || pingPressed) &&
                        styles.warmthHoldBtnActive,
                    ]}
                    accessibilityLabel="Send warmth to your partner"
                  >
                    <Heart
                      size={15}
                      color={
                        isHoldingHeart || pingPressed
                          ? '#FFFFFF'
                          : THEME.colors.brand
                      }
                      fill={
                        isHoldingHeart || pingPressed
                          ? '#FFFFFF'
                          : THEME.colors.brand
                      }
                    />
                    <Text
                      style={[
                        styles.warmthHoldText,
                        (isHoldingHeart || pingPressed) && { color: '#FFFFFF' },
                      ]}
                    >
                      {isHoldingHeart
                        ? `Sending warmth to ${profile?.partner_name || 'partner'}...`
                        : pingPressed
                          ? 'Warmth sent'
                          : `Thinking of ${profile?.partner_name || 'you'}`}
                    </Text>
                  </Pressable>
                </Animated.View>

                <TouchableOpacity
                  style={styles.holdTogetherChip}
                  onPress={() => router.push('/heartbeat' as any)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.holdTogetherChipText}>Hold together</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <TouchableOpacity
              style={styles.unpairedRow}
              onPress={() =>
                router.push({ pathname: '/auth' as any, params: { step: 'pair' } })
              }
              activeOpacity={0.75}
            >
              <View style={styles.unpairedIconBox}>
                <Link2 size={18} color={THEME.colors.ink} />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.unpairedTitle}>
                  Connect with your partner
                </Text>
                <Text style={styles.unpairedSub}>
                  Enter or share a pairing code to sync your space
                </Text>
              </View>
              <ChevronRight size={18} color={THEME.colors.inkMuted} />
            </TouchableOpacity>
          )}
        </LinearGradient>

        {/* Your Status Strip */}
        <View style={styles.sectionBlock}>
          <Text style={styles.eyebrow}>HOW YOUR HEART FEELS</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.moodScroll}
          >
            {MOODS.map(({ label, Icon }) => {
              const active = myMood === label;
              return (
                <TouchableOpacity
                  key={label}
                  style={[styles.moodChip, active && styles.moodChipActive]}
                  onPress={() => handleSelectMood(label)}
                  activeOpacity={0.8}
                >
                  <Icon
                    size={13}
                    color={active ? '#FFFFFF' : THEME.colors.inkSecondary}
                    strokeWidth={2}
                  />
                  <Text
                    style={[
                      styles.moodChipText,
                      active && styles.moodChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[styles.eyebrow, { marginTop: 14 }]}>WHAT I NEED TODAY</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.moodScroll}
          >
            {NEED_TODAY_OPTIONS.map((option) => {
              const active = activeNeedToday === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.needChip, active && styles.needChipActive]}
                  onPress={() => handleSelectNeedToday(option)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.needChipText,
                      active && styles.needChipTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Daily Rhythm & Streak Card */}
        <View style={styles.streakCard}>
          <View style={styles.streakTopRow}>
            <View style={styles.streakLeft}>
              <View style={styles.flameCircle}>
                <Flame
                  size={16}
                  color={THEME.colors.brand}
                  fill={
                    (activeStreak?.current_streak || 0) > 0
                      ? THEME.colors.accentSoft
                      : 'transparent'
                  }
                />
              </View>
              <View>
                <Text style={styles.eyebrow}>DAILY RHYTHM</Text>
                <Text style={styles.streakTitle}>
                  {activeStreak?.current_streak || 0}{' '}
                  {(activeStreak?.current_streak || 0) === 1 ? 'day' : 'days'} together
                </Text>
              </View>
            </View>
            <View style={styles.streakRightMeta}>
              <Text style={styles.streakSubMeta}>
                Best {activeStreak?.longest_streak || 0}d
              </Text>
              {activeLoveLanguage ? (
                <Text style={styles.loveLangTag} numberOfLines={1}>
                  {activeLoveLanguage}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.rhythmDotsRow}>
            {(
              [
                { label: 'Check-in', done: dailySummary.checkinDone },
                { label: 'Prompt', done: dailySummary.promptDone },
                { label: 'Pulse / Play', done: dailySummary.pulseOrPlayDone },
              ] as const
            ).map((step) => (
              <View key={step.label} style={styles.rhythmDotCell}>
                <View
                  style={[
                    styles.rhythmDot,
                    step.done && styles.rhythmDotDone,
                  ]}
                >
                  {step.done ? (
                    <Check size={10} color="#FFFFFF" strokeWidth={2.5} />
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.rhythmDotLabel,
                    step.done && styles.rhythmDotLabelDone,
                  ]}
                >
                  {step.label}
                </Text>
              </View>
            ))}
          </View>

          <Text style={styles.partnerRhythmStatus}>
            {profile?.partner_id
              ? dailySummary.partnerCheckedIn
                ? `${profile?.partner_name || 'Your partner'} checked in today`
                : `Waiting for ${profile?.partner_name || 'your partner'}'s check-in today`
              : 'Pair with your partner to grow a shared daily streak'}
          </Text>
        </View>

        {/* Daily Ritual Card */}
        {profile?.partner_id ? (
          <View style={styles.ritualCard}>
            <View style={styles.ritualTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}>A QUIET CHECK-IN</Text>
                <Text style={styles.ritualTitle}>{ritualInfo.title}</Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.ritualQuickBtn,
                  ritualSentKey === ritualInfo.key && styles.ritualQuickBtnSent,
                ]}
                onPress={() => handleSendDailyRitual(ritualInfo.defaultText)}
                disabled={ritualSending}
                activeOpacity={0.85}
              >
                {ritualSentKey === ritualInfo.key ? (
                  <>
                    <Check size={13} color={THEME.colors.brand} />
                    <Text style={styles.ritualQuickTextSent}>Sent</Text>
                  </>
                ) : (
                  <>
                    <Send size={12} color="#FFFFFF" />
                    <Text style={styles.ritualQuickText}>Send check-in</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.ritualInputRow}>
              <TextInput
                style={styles.ritualInput}
                placeholder={ritualInfo.placeholder}
                placeholderTextColor={THEME.colors.inkMuted}
                value={ritualInput}
                onChangeText={setRitualInput}
              />
              {ritualInput.trim().length > 0 ? (
                <TouchableOpacity
                  style={styles.ritualSendCustomBtn}
                  onPress={() => handleSendDailyRitual(ritualInput)}
                  disabled={ritualSending}
                  activeOpacity={0.85}
                >
                  <Send size={13} color="#FFFFFF" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Daily Prompt Card */}
        <View style={styles.card}>
          <View style={styles.promptTopBar}>
            <Text style={styles.eyebrow}>
              {now.getHours() >= 18 ? "TONIGHT'S QUESTION" : "TODAY'S QUESTION"}
            </Text>
            <View style={styles.categoryChip}>
              <Text style={styles.categoryChipText}>
                {TODAY_QUESTION.category}
              </Text>
            </View>
          </View>

          <Text style={styles.promptQuestion}>{TODAY_QUESTION.question}</Text>

          {myAnswer ? (
            <View style={styles.myAnswerBox}>
              <Text style={styles.answerEyebrow}>YOUR REPLY</Text>
              <Text style={styles.answerBody}>{myAnswer.answer_text}</Text>
            </View>
          ) : (
            <View style={styles.replyInputRow}>
              <TextInput
                style={styles.replyInput}
                placeholder="Write your reply..."
                placeholderTextColor={THEME.colors.inkMuted}
                value={answerInput}
                onChangeText={setAnswerInput}
              />
              <TouchableOpacity
                style={[
                  styles.replySendBtn,
                  (!answerInput.trim() || submittingAnswer) && { opacity: 0.45 },
                ]}
                onPress={handleAnswerSubmit}
                disabled={!answerInput.trim() || submittingAnswer}
                activeOpacity={0.85}
              >
                <Send size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}

          {myAnswer && partnerAnswer ? (
            <View style={styles.partnerAnswerBox}>
              <Text style={[styles.answerEyebrow, { color: THEME.colors.accent }]}>
                {(profile?.partner_name || 'PARTNER').toUpperCase()}
              </Text>
              <Text style={styles.answerBody}>{partnerAnswer.answer_text}</Text>
            </View>
          ) : !myAnswer && partnerAnswer ? (
            <View style={styles.lockedRow}>
              <Lock size={14} color={THEME.colors.accent} />
              <Text style={styles.lockedText}>
                {profile?.partner_name || 'Your partner'} has already answered.
                Submit yours to reveal.
              </Text>
            </View>
          ) : (
            <View style={styles.waitingRow}>
              <Lock size={13} color={THEME.colors.inkMuted} />
              <Text style={styles.waitingText}>
                {myAnswer
                  ? `Waiting for ${profile?.partner_name || 'your partner'} to reply.`
                  : 'Answers reveal together once you both reply.'}
              </Text>
            </View>
          )}
        </View>

        {/* Moments Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.momentsHeader}>
            <Text style={styles.sectionTitle}>Moments between us</Text>
            <View style={styles.momentsBtnRow}>
              <TouchableOpacity
                onPress={() => router.push('/doodle' as any)}
                style={styles.momentsAddBtn}
                activeOpacity={0.75}
              >
                <PenTool size={12} color={THEME.colors.brand} />
                <Text style={styles.momentsAddText}>Draw</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/publish' as any)}
                style={styles.momentsAddBtn}
                activeOpacity={0.75}
              >
                <Plus size={13} color={THEME.colors.ink} />
                <Text style={styles.momentsAddText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {latestFeaturedPost ? (
            <View style={styles.card}>
              <View style={styles.momentAuthorRow}>
                <View style={styles.momentAuthorLeft}>
                  <View style={styles.momentAvatarFallback}>
                    <Text style={styles.momentAvatarLetter}>
                      {isDemo
                        ? (profile?.name?.charAt(0) || 'T').toUpperCase()
                        : partnerInitial}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.momentAuthorName}>
                      {isDemo
                        ? profile?.name || 'You'
                        : profile?.partner_name || 'Partner'}
                    </Text>
                    <Text style={styles.momentTimestamp}>
                      {formatDistanceToNow(
                        new Date(latestFeaturedPost.created_at),
                        { addSuffix: true }
                      )}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.likePill,
                    isPostLiked(latestFeaturedPost.id) && styles.likePillActive,
                  ]}
                  onPress={() => handleLikePost(latestFeaturedPost.id)}
                  activeOpacity={0.75}
                >
                  <Heart
                    size={13}
                    color={
                      isPostLiked(latestFeaturedPost.id)
                        ? THEME.colors.accent
                        : THEME.colors.inkSecondary
                    }
                    fill={
                      isPostLiked(latestFeaturedPost.id)
                        ? THEME.colors.accent
                        : 'transparent'
                    }
                  />
                  <Text
                    style={[
                      styles.likePillText,
                      isPostLiked(latestFeaturedPost.id) && {
                        color: THEME.colors.accent,
                      },
                    ]}
                  >
                    {isPostLiked(latestFeaturedPost.id) ? 'Saved' : 'Like'}
                  </Text>
                </TouchableOpacity>
              </View>

              {latestFeaturedPost.image_url ? (
                <Image
                  source={{ uri: latestFeaturedPost.image_url }}
                  style={styles.momentPhoto}
                  contentFit="cover"
                  transition={220}
                />
              ) : null}

              {latestFeaturedPost.text ? (
                isDoodlePayload(latestFeaturedPost.text) ? (
                  <DoodlePreview payload={latestFeaturedPost.text} />
                ) : (
                  <Text style={styles.momentCaption}>
                    {latestFeaturedPost.text}
                  </Text>
                )
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyMomentsCard}>
              <View style={styles.emptyMomentsIcon}>
                <Camera size={20} color={THEME.colors.inkSecondary} strokeWidth={1.75} />
              </View>
              <Text style={styles.emptyMomentsTitle}>No moments yet</Text>
              <Text style={styles.emptyMomentsSub}>
                Photos and updates you share appear here.
              </Text>
              <TouchableOpacity
                style={styles.emptyMomentsCta}
                onPress={() => router.push('/publish' as any)}
                activeOpacity={0.85}
              >
                <Text style={styles.emptyMomentsCtaText}>Share a moment</Text>
              </TouchableOpacity>
            </View>
          )}

          {remainingPosts.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.earlierScroll}
            >
              {remainingPosts.map((post: any) => (
                <View key={post.id} style={styles.miniPostCard}>
                  {post.image_url ? (
                    <Image
                      source={{ uri: post.image_url }}
                      style={styles.miniPostImg}
                      contentFit="cover"
                    />
                  ) : isDoodlePayload(post.text) ? (
                    <DoodlePreview payload={post.text} compact />
                  ) : (
                    <View style={styles.miniPostTextIcon}>
                      <MessageSquare size={15} color={THEME.colors.inkSecondary} />
                    </View>
                  )}
                  {post.text && !isDoodlePayload(post.text) ? (
                    <Text style={styles.miniPostText} numberOfLines={2}>
                      {post.text}
                    </Text>
                  ) : isDoodlePayload(post.text) ? (
                    <Text style={styles.miniPostText} numberOfLines={1}>
                      Handwritten note
                    </Text>
                  ) : null}
                  <Text style={styles.miniPostTime}>
                    {formatDistanceToNow(new Date(post.created_at), {
                      addSuffix: true,
                    })}
                  </Text>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Shared Countdowns */}
        <View style={styles.sectionBlock}>
          <View style={styles.momentsHeader}>
            <Text style={styles.sectionTitle}>Shared Countdowns</Text>
            <TouchableOpacity
              onPress={() => setShowCountdownModal(true)}
              style={styles.momentsAddBtn}
              activeOpacity={0.75}
            >
              <Plus size={13} color={THEME.colors.brand} />
              <Text style={styles.momentsAddText}>Add date</Text>
            </TouchableOpacity>
          </View>

          {activeCountdowns.length === 0 ? (
            <TouchableOpacity
              style={styles.emptyCountdownCard}
              onPress={() => setShowCountdownModal(true)}
              activeOpacity={0.82}
            >
              <CalendarDays size={17} color={THEME.colors.brand} />
              <Text style={styles.emptyCountdownText}>
                Add upcoming trips, anniversaries, or milestones to count down
                together.
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ gap: 9 }}>
              {activeCountdowns.slice(0, 4).map((cd) => {
                const target = new Date(cd.target_date);
                const daysLeft = Number.isNaN(target.getTime())
                  ? 0
                  : Math.max(0, differenceInDays(target, now));
                return (
                  <View key={cd.id} style={styles.countdownRow}>
                    <View style={styles.countdownDaysBadge}>
                      <Text style={styles.countdownDaysNum}>{daysLeft}</Text>
                      <Text style={styles.countdownDaysLbl}>
                        {daysLeft === 1 ? 'day' : 'days'}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.countdownTitle}>{cd.title}</Text>
                      <Text style={styles.countdownMeta}>
                        {cd.category} ·{' '}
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

        {/* Explore Together Card */}
        <View style={styles.exploreCard}>
          <TouchableOpacity
            style={[styles.exploreRow, styles.exploreRowBorder]}
            onPress={() => router.push('/play' as any)}
            activeOpacity={0.78}
          >
            <View style={styles.deckIconBox}>
              <Layers size={18} color={THEME.colors.ink} strokeWidth={1.85} />
            </View>
            <View style={styles.deckTextWrap}>
              <Text style={styles.deckTitle}>Couple Games & Deck</Text>
              <Text style={styles.deckSubtitle}>
                4 interactive games & 40-prompt deck
              </Text>
            </View>
            <ChevronRight size={18} color={THEME.colors.inkMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.exploreRow}
            onPress={() => router.push('/bucketlist' as any)}
            activeOpacity={0.78}
          >
            <View style={styles.deckIconBox}>
              <ListChecks size={18} color={THEME.colors.brand} strokeWidth={1.85} />
            </View>
            <View style={styles.deckTextWrap}>
              <Text style={styles.deckTitle}>Shared Bucket List</Text>
              <Text style={styles.deckSubtitle}>
                Dates, places, and dreams for two
              </Text>
            </View>
            <ChevronRight size={18} color={THEME.colors.inkMuted} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Add Countdown Modal */}
      <Modal
        visible={showCountdownModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCountdownModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.countdownModalCard}>
            <View style={styles.countdownModalHeader}>
              <Text style={styles.countdownModalTitle}>New Countdown</Text>
              <TouchableOpacity
                onPress={() => setShowCountdownModal(false)}
                style={styles.countdownModalClose}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.countdownModalInput}
              placeholder="e.g. Autumn flight to Lisbon"
              placeholderTextColor={THEME.colors.inkMuted}
              value={countdownTitle}
              onChangeText={setCountdownTitle}
            />

            <View style={styles.countdownCatRow}>
              {(['Trip', 'Anniversary', 'Reunion', 'Milestone'] as const).map(
                (cat) => {
                  const active = countdownCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setCountdownCategory(cat)}
                      style={[
                        styles.countdownCatChip,
                        active && styles.countdownCatChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.countdownCatText,
                          active && styles.countdownCatTextActive,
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
              minDate={format(now, 'yyyy-MM-dd')}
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
                todayTextColor: THEME.colors.brand,
                arrowColor: THEME.colors.ink,
                dayTextColor: THEME.colors.ink,
                monthTextColor: THEME.colors.ink,
              }}
            />

            <TouchableOpacity
              style={[
                styles.countdownSaveBtn,
                (!countdownTitle.trim() || !countdownDateStr || savingCountdown) && {
                  opacity: 0.5,
                },
              ]}
              onPress={handleAddCountdown}
              disabled={!countdownTitle.trim() || !countdownDateStr || savingCountdown}
              activeOpacity={0.85}
            >
              <Text style={styles.countdownSaveText}>
                {savingCountdown ? 'Saving...' : 'Save countdown'}
              </Text>
            </TouchableOpacity>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  greetingTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 25,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  wordmark: {
    fontFamily: THEME.fonts.serif,
    fontSize: 27,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  sanctuaryTop: {
    alignItems: 'center',
    marginBottom: 16,
  },
  dualAvatarsLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sanctuaryAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  sanctuaryAvatarRight: {
    marginLeft: -8,
  },
  sanctuaryAvatarImg: {
    width: 48,
    height: 48,
  },
  sanctuaryAvatarLetter: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  sanctuaryHeartJoin: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: THEME.colors.brand,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
    zIndex: 3,
  },
  sanctuaryCoupleTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 21,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.3,
  },
  sanctuaryMoodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
    marginTop: 7,
  },
  sanctuaryMoodDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: THEME.colors.success,
  },
  sanctuaryMoodText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  sanctuaryPoetry: {
    fontFamily: THEME.fonts.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: THEME.colors.brand,
    marginTop: 8,
    textAlign: 'center',
  },
  keepsakeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  keepsakePill: {
    flex: 1,
    backgroundColor: 'rgba(255, 253, 253, 0.85)',
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.inner,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  keepsakeNum: {
    fontFamily: THEME.fonts.serif,
    fontSize: 26,
    fontWeight: '600',
    color: THEME.colors.ink,
    lineHeight: 30,
  },
  keepsakeLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  keepsakeSub: {
    fontSize: 10.5,
    color: THEME.colors.inkMuted,
    marginTop: 2,
  },
  warmthActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  warmthHoldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.pill,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  warmthHoldBtnActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  warmthHoldText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  holdTogetherChip: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.pill,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  holdTogetherChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  dateCaption: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  shareMomentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: THEME.radii.pill,
    gap: 5,
  },
  shareMomentBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },

  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 18,
    marginBottom: 16,
    ...THEME.shadow.card,
  },
  heroCard: {
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    padding: 18,
    marginBottom: 16,
    ...THEME.shadow.elevated,
  },
  coupleCrestBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  dualAvatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crestAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  crestAvatarLeft: {
    zIndex: 1,
  },
  crestAvatarRight: {
    marginLeft: -4,
    zIndex: 1,
  },
  crestHeartJoin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: THEME.colors.brand,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -4,
    zIndex: 2,
  },
  crestAvatarImg: {
    width: 28,
    height: 28,
  },
  crestAvatarLetter: {
    fontFamily: THEME.fonts.serif,
    fontSize: 12,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  romanceLine: {
    flex: 1,
    textAlign: 'right',
    fontFamily: THEME.fonts.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: THEME.colors.brand,
  },
  heartbeatAmbientRing: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(189, 85, 104, 0.12)',
  },

  /* Partner Presence */
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarImg: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  avatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: THEME.colors.success,
    borderWidth: 2,
    borderColor: THEME.colors.surface,
  },
  partnerInfo: {
    flex: 1,
    marginLeft: 13,
    marginRight: 10,
  },
  partnerNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  partnerName: {
    fontSize: 16,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.2,
  },
  partnerMoodChip: {
    backgroundColor: THEME.colors.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: THEME.radii.pill,
  },
  partnerMoodText: {
    fontSize: 11,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  partnerMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  metaText: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
  },
  metaSep: {
    color: THEME.colors.inkMuted,
    fontSize: 12,
    marginHorizontal: 2,
  },
  lastPulseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  lastPulseText: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    fontWeight: '500',
  },

  /* Compact Tactile Heartbeat Orb */
  heartbeatOrbOuter: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartbeatRipple: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.colors.accentSoft,
  },
  heartbeatBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartbeatBtnActive: {
    backgroundColor: THEME.colors.accent,
    borderColor: THEME.colors.accent,
  },

  /* Unpaired state */
  unpairedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  unpairedIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unpairedTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  unpairedSub: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },

  hairline: {
    height: 1,
    backgroundColor: THEME.colors.border,
    marginVertical: 15,
  },

  /* Dual Couple Metrics (Days Together & Reunion) */
  dualMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCol: {
    flex: 1,
    paddingVertical: 2,
  },
  verticalDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: THEME.colors.border,
    marginHorizontal: 14,
  },
  metricNumber: {
    fontFamily: THEME.fonts.serif,
    fontSize: 32,
    fontWeight: '600',
    color: THEME.colors.ink,
    lineHeight: 36,
    letterSpacing: -0.6,
  },
  metricLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginTop: 2,
  },
  metricSub: {
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  metricUnset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 10,
  },
  metricUnsetText: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },

  /* Sections */
  sectionBlock: {
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.inkMuted,
    letterSpacing: 1.1,
  },
  moodScroll: {
    gap: 8,
    paddingTop: 9,
    paddingBottom: 2,
  },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  moodChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  moodChipText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  moodChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  /* Daily Prompt */
  promptTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  categoryChip: {
    backgroundColor: THEME.colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  promptQuestion: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19.5,
    lineHeight: 27,
    fontWeight: '500',
    color: THEME.colors.ink,
    marginBottom: 14,
  },
  replyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  replyInput: {
    flex: 1,
    fontSize: 14,
    color: THEME.colors.ink,
    paddingVertical: 8,
  },
  replySendBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  myAnswerBox: {
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 13,
  },
  partnerAnswerBox: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.control,
    padding: 13,
    marginTop: 10,
  },
  answerEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.inkMuted,
    letterSpacing: 0.9,
    marginBottom: 4,
  },
  answerBody: {
    fontSize: 14,
    color: THEME.colors.ink,
    lineHeight: 20,
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.control,
    padding: 12,
    marginTop: 12,
  },
  lockedText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.colors.accent,
    fontWeight: '500',
    lineHeight: 18,
  },
  waitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
  },
  waitingText: {
    fontSize: 12.5,
    color: THEME.colors.inkMuted,
  },

  /* Moments */
  momentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.2,
  },
  momentsAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: THEME.radii.pill,
  },
  momentsAddText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  momentAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  momentAuthorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  momentAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  momentAvatarLetter: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  momentAuthorName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  momentTimestamp: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
  },
  likePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: THEME.radii.pill,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    backgroundColor: THEME.colors.surface,
  },
  likePillActive: {
    backgroundColor: THEME.colors.accentSoft,
    borderColor: THEME.colors.borderStrong,
  },
  likePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  momentPhoto: {
    width: '100%',
    height: 240,
    borderRadius: THEME.radii.inner,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  momentCaption: {
    fontSize: 14.5,
    color: THEME.colors.ink,
    lineHeight: 21,
    marginTop: 11,
  },
  emptyMomentsCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
    ...THEME.shadow.card,
  },
  emptyMomentsIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyMomentsTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  emptyMomentsSub: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  emptyMomentsCta: {
    marginTop: 16,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
  },
  emptyMomentsCtaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  earlierScroll: {
    paddingTop: 10,
    gap: 10,
  },
  miniPostCard: {
    width: 140,
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.inner,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 10,
  },
  miniPostImg: {
    width: '100%',
    height: 86,
    borderRadius: 9,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  miniPostTextIcon: {
    width: '100%',
    height: 64,
    borderRadius: 9,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPostText: {
    fontSize: 12,
    color: THEME.colors.ink,
    marginTop: 7,
    lineHeight: 16,
  },
  miniPostTime: {
    fontSize: 10.5,
    color: THEME.colors.inkMuted,
    marginTop: 4,
  },

  /* Explore Card */
  exploreCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  exploreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  exploreRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  orbColumn: {
    alignItems: 'center',
    gap: 4,
  },
  holdLinkPill: {
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  holdLinkText: {
    fontSize: 10,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  distanceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  distanceCity: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  distanceLineWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  distanceLine: {
    flex: 1,
    height: 1,
    backgroundColor: THEME.colors.borderStrong,
  },
  distanceBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  progressSection: {
    marginTop: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: THEME.colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: THEME.colors.brand,
  },
  progressCaption: {
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
    marginTop: 5,
    fontWeight: '500',
  },
  milestoneNote: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    marginTop: 8,
    fontWeight: '500',
  },
  ritualCard: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    padding: 16,
    marginBottom: 16,
    ...THEME.shadow.card,
  },
  ritualTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 11,
  },
  ritualTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 17.5,
    fontWeight: '500',
    color: THEME.colors.ink,
    marginTop: 2,
  },
  ritualQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  ritualQuickBtnSent: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
  },
  ritualQuickText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  ritualQuickTextSent: {
    color: THEME.colors.brand,
    fontSize: 12,
    fontWeight: '600',
  },
  ritualInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  ritualInput: {
    flex: 1,
    fontSize: 13.5,
    color: THEME.colors.ink,
    paddingVertical: 8,
  },
  ritualSendCustomBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  momentsBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  deckRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 16,
    ...THEME.shadow.card,
  },
  deckIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckTextWrap: {
    flex: 1,
    marginLeft: 13,
  },
  deckTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  deckSubtitle: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  partnerKeepsakeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  partnerKeepsakePill: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: THEME.radii.pill,
  },
  partnerKeepsakeText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  needChip: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  needChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  needChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME.colors.ink,
  },
  needChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  streakCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 16,
    marginBottom: 16,
    ...THEME.shadow.card,
  },
  streakTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  streakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flameCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: THEME.colors.accentSoft,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginTop: 1,
  },
  streakRightMeta: {
    alignItems: 'flex-end',
    maxWidth: 150,
  },
  streakSubMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  loveLangTag: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.brand,
    marginTop: 2,
  },
  rhythmDotsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  rhythmDotCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  rhythmDot: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.colors.surface,
  },
  rhythmDotDone: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  rhythmDotLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  rhythmDotLabelDone: {
    color: THEME.colors.ink,
    fontWeight: '600',
  },
  partnerRhythmStatus: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    textAlign: 'center',
    fontWeight: '500',
  },
  emptyCountdownCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 15,
    ...THEME.shadow.card,
  },
  emptyCountdownText: {
    flex: 1,
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 18,
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 13,
    ...THEME.shadow.card,
  },
  countdownDaysBadge: {
    minWidth: 52,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
  },
  countdownDaysNum: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  countdownDaysLbl: {
    fontSize: 10,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  countdownTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  countdownMeta: {
    fontSize: 11.5,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(42, 28, 32, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  countdownModalCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 18,
    ...THEME.shadow.elevated,
  },
  countdownModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  countdownModalTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  countdownModalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownModalInput: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.colors.ink,
    marginBottom: 10,
  },
  countdownCatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  countdownCatChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  countdownCatChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  countdownCatText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  countdownCatTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  countdownSaveBtn: {
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  countdownSaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
