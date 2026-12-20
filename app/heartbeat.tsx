import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Animated,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, Heart } from 'lucide-react-native';
import * as SecureStore from '../utils/storage';
import { supabase } from '../lib/supabase/client';
import { apiGetMe, apiSendPing } from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import { useDemoStore } from '../stores/useDemoStore';
import { useEngagementStore } from '../stores/useEngagementStore';
import { THEME } from '../constants/theme';
import { showToast } from '../components/ui/Toast';

export default function HeartbeatScreen() {
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<any>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [partnerHolding, setPartnerHolding] = useState(false);
  const [demoSimPartner, setDemoSimPartner] = useState(false);

  const channelRef = useRef<any>(null);
  const hapticIntervalRef = useRef<any>(null);
  const doubleBeatTimeoutRef = useRef<any>(null);

  const ring1Scale = useRef(new Animated.Value(1)).current;
  const ring1Opacity = useRef(new Animated.Value(0)).current;
  const ring2Scale = useRef(new Animated.Value(1)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;
  const ring3Scale = useRef(new Animated.Value(1)).current;
  const ring3Opacity = useRef(new Animated.Value(0)).current;
  const orbScale = useRef(new Animated.Value(1)).current;

  const addDemoPing = useDemoStore((state) => state.addPing);
  const recordDemoCheckin = useDemoStore((state) => state.recordDailyCheckin);
  const recordEngagementCheckin = useEngagementStore(
    (state) => state.recordRitualCheckin
  );
  const useNativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    SecureStore.getItemAsync('couple_app_user').then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        setUser(parsed);
        if (parsed.id && parsed.id !== 'demo-user-1') {
          apiGetMe(parsed.id)
            .then((fresh) => {
              if (fresh) setUser(fresh);
            })
            .catch(() => {});
        }
      } catch {
        // ignore
      }
    });

    return () => {
      if (hapticIntervalRef.current) clearInterval(hapticIntervalRef.current);
      if (doubleBeatTimeoutRef.current) clearTimeout(doubleBeatTimeoutRef.current);
    };
  }, []);

  const isDemo = user?.id === 'demo-user-1';
  const partnerId = user?.partner_id || null;
  const partnerName = user?.partner_name || 'Your partner';
  const effectivePartnerHolding = isDemo ? demoSimPartner : partnerHolding;
  const bothHolding = isHolding && effectivePartnerHolding;

  useEffect(() => {
    if (!user?.id || !partnerId || isDemo) return;

    const roomName = `heartbeat:${[user.id, partnerId].sort().join('_')}`;
    const channel = supabase.channel(roomName, {
      config: { presence: { key: user.id } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<string, any[]>;
        const partnerEntries = state[partnerId] || [];
        const active = partnerEntries.some((entry) => Boolean(entry?.holding));
        setPartnerHolding(active);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: user.id, holding: false });
        }
      });

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [user?.id, partnerId, isDemo]);

  const fireWave = () => {
    const animateRing = (
      scaleVal: Animated.Value,
      opacityVal: Animated.Value,
      delay: number
    ) => {
      scaleVal.setValue(0.95);
      opacityVal.setValue(0.42);
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(scaleVal, {
            toValue: 2.05,
            duration: 950,
            useNativeDriver,
          }),
          Animated.timing(opacityVal, {
            toValue: 0,
            duration: 950,
            useNativeDriver,
          }),
        ]),
      ]).start();
    };

    animateRing(ring1Scale, ring1Opacity, 0);
    animateRing(ring2Scale, ring2Opacity, 180);
    animateRing(ring3Scale, ring3Opacity, 360);

    Animated.sequence([
      Animated.timing(orbScale, {
        toValue: 1.07,
        duration: 130,
        useNativeDriver,
      }),
      Animated.timing(orbScale, {
        toValue: 0.99,
        duration: 120,
        useNativeDriver,
      }),
      Animated.timing(orbScale, {
        toValue: 1.04,
        duration: 130,
        useNativeDriver,
      }),
      Animated.timing(orbScale, {
        toValue: 1,
        duration: 200,
        useNativeDriver,
      }),
    ]).start();
  };

  const playDoubleBeat = () => {
    fireWave();
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      doubleBeatTimeoutRef.current = setTimeout(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      }, 130);
    }
  };

  const handlePressIn = () => {
    setIsHolding(true);
    playDoubleBeat();
    if (channelRef.current && user?.id && !isDemo) {
      channelRef.current.track({ user_id: user.id, holding: true }).catch(() => {});
    }
    if (hapticIntervalRef.current) clearInterval(hapticIntervalRef.current);
    hapticIntervalRef.current = setInterval(playDoubleBeat, 850);
  };

  const handlePressOut = async () => {
    if (hapticIntervalRef.current) {
      clearInterval(hapticIntervalRef.current);
      hapticIntervalRef.current = null;
    }
    if (doubleBeatTimeoutRef.current) {
      clearTimeout(doubleBeatTimeoutRef.current);
      doubleBeatTimeoutRef.current = null;
    }
    if (!isHolding) return;
    setIsHolding(false);

    if (channelRef.current && user?.id && !isDemo) {
      channelRef.current.track({ user_id: user.id, holding: false }).catch(() => {});
    }

    if (!partnerId) return;
    const ping = {
      id: `ping-${Date.now()}`,
      sender_id: user?.id || 'demo-user-1',
      receiver_id: partnerId,
      created_at: new Date().toISOString(),
    };
    if (isDemo) {
      addDemoPing(ping);
      recordDemoCheckin({ ritualType: 'heartbeat' });
      showToast(`Pulse sent to ${partnerName}`, 'love');
    } else {
      recordEngagementCheckin({
        userId: user.id,
        partnerId,
        ritualType: 'heartbeat',
        senderName: user?.name,
      }).catch(() => {});
      apiSendPing(user.id, partnerId, user?.name)
        .then(() => {
          showToast(`Pulse sent to ${partnerName}`, 'love');
        })
        .catch((err) => {
          showToast(formatAppError(err), 'error', 3600);
        });
    }
  };

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + 12,
          paddingBottom: Math.max(insets.bottom, 24),
          backgroundColor: bothHolding ? '#F9E5EA' : THEME.colors.bg,
        },
      ]}
    >
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <ArrowLeft size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerEyebrow}>HOLD TOGETHER</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={styles.centerContent}>
        <Text style={styles.serifHeading}>
          {bothHolding
            ? `${partnerName} is holding your hand right now`
            : effectivePartnerHolding
              ? `${partnerName} is waiting on the line`
              : isHolding
                ? `Sending warmth to ${partnerName}`
                : 'Hold to share your heartbeat'}
        </Text>
        <Text style={styles.subCaption}>
          {bothHolding
            ? 'Two hands, across the distance.'
            : effectivePartnerHolding
              ? 'Press and hold the orb to meet in the middle.'
              : 'Press and hold quietly. When both of you hold at once, both screens glow together.'}
        </Text>

        <View style={styles.orbStage}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                transform: [{ scale: ring1Scale }],
                opacity: ring1Opacity,
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                transform: [{ scale: ring2Scale }],
                opacity: ring2Opacity,
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                transform: [{ scale: ring3Scale }],
                opacity: ring3Opacity,
              },
            ]}
          />

          <Animated.View style={{ transform: [{ scale: orbScale }] }}>
            <Pressable
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              style={[
                styles.orbButton,
                (isHolding || bothHolding) && styles.orbButtonActive,
              ]}
            >
              <Heart
                size={46}
                color={isHolding || bothHolding ? '#FFFFFF' : THEME.colors.brand}
                fill={isHolding || bothHolding ? '#FFFFFF' : THEME.colors.brand}
                strokeWidth={1.7}
              />
              <Text
                style={[
                  styles.orbLabel,
                  (isHolding || bothHolding) && { color: '#FFFFFF' },
                ]}
              >
                {isHolding ? 'Holding' : 'Hold'}
              </Text>
            </Pressable>
          </Animated.View>
        </View>

        <View style={styles.presencePill}>
          <View
            style={[
              styles.presenceDot,
              {
                backgroundColor: effectivePartnerHolding
                  ? THEME.colors.brand
                  : partnerId
                    ? THEME.colors.success
                    : THEME.colors.inkMuted,
              },
            ]}
          />
          <Text style={styles.presenceText}>
            {effectivePartnerHolding
              ? `${partnerName} is holding`
              : partnerId
                ? `${partnerName} is connected`
                : 'Waiting to pair'}
          </Text>
        </View>
      </View>

      {isDemo ? (
        <View style={styles.demoBar}>
          <TouchableOpacity
            style={[
              styles.demoToggleBtn,
              demoSimPartner && styles.demoToggleBtnActive,
            ]}
            onPress={() => setDemoSimPartner((p) => !p)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.demoToggleText,
                demoSimPartner && styles.demoToggleTextActive,
              ]}
            >
              {demoSimPartner
                ? `Stop simulating ${partnerName} holding`
                : `Preview ${partnerName} holding with you`}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: THEME.colors.inkSecondary,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  serifHeading: {
    fontFamily: THEME.fonts.serif,
    fontSize: 25,
    fontWeight: '500',
    color: THEME.colors.ink,
    textAlign: 'center',
    lineHeight: 33,
    marginBottom: 10,
  },
  subCaption: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
    marginBottom: 42,
  },
  orbStage: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 34,
  },
  ring: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: THEME.colors.brand,
  },
  orbButton: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: THEME.colors.surface,
    borderWidth: 2,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...THEME.shadow.elevated,
  },
  orbButtonActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.accentDark,
  },
  orbLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.brand,
    letterSpacing: 0.4,
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  presenceDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  presenceText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  demoBar: {
    alignItems: 'center',
  },
  demoToggleBtn: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: THEME.radii.pill,
  },
  demoToggleBtnActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  demoToggleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  demoToggleTextActive: {
    color: '#FFFFFF',
  },
});
