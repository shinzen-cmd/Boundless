import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, AlertCircle, Info, Heart, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { create } from 'zustand';
import { THEME } from '../../constants/theme';

export type ToastType = 'success' | 'error' | 'info' | 'love';

interface ToastState {
  visible: boolean;
  message: string;
  type: ToastType;
  duration: number;
  show: (message: string, type?: ToastType, duration?: number) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  visible: false,
  message: '',
  type: 'info',
  duration: 2600,
  show: (message: string, type = 'info', duration = 2600) => {
    set({ visible: true, message, type, duration });
  },
  hide: () => {
    set({ visible: false });
  },
}));

export const showToast = (
  message: string,
  type: ToastType = 'info',
  duration = 2600
) => {
  useToastStore.getState().show(message, type, duration);
};

export const Toast: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { visible, message, type, duration, hide } = useToastStore();
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -20,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      hide();
    });
  };

  useEffect(() => {
    if (!visible) return;

    if (Platform.OS !== 'web') {
      if (type === 'love') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else if (type === 'error') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }

    translateY.setValue(-20);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        tension: 120,
        friction: 14,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      dismiss();
    }, duration);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [visible, message, type, duration]);

  if (!visible) return null;

  const renderIcon = () => {
    switch (type) {
      case 'love':
        return <Heart size={15} color="#E68A96" fill="#E68A96" />;
      case 'success':
        return <Check size={15} color="#6FCF97" strokeWidth={2.5} />;
      case 'error':
        return <AlertCircle size={15} color="#EB7A7A" strokeWidth={2.2} />;
      case 'info':
      default:
        return <Info size={15} color="#D4D1CA" strokeWidth={2.2} />;
    }
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, 12) + 6,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={dismiss}
        style={[styles.pill, type === 'error' && styles.pillError]}
      >
        <View
          style={[
            styles.iconWrap,
            type === 'error' && styles.iconWrapError,
          ]}
        >
          {renderIcon()}
        </View>
        <Text style={styles.message} numberOfLines={3}>
          {message}
        </Text>
        <X size={14} color="rgba(255,255,255,0.55)" />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.ink,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: THEME.radii.inner,
    paddingHorizontal: 14,
    paddingVertical: 11,
    maxWidth: 388,
    gap: 10,
    ...THEME.shadow.elevated,
  },
  pillError: {
    backgroundColor: '#3D1622',
    borderColor: 'rgba(224, 132, 150, 0.45)',
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapError: {
    backgroundColor: 'rgba(235, 122, 122, 0.16)',
  },
  message: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#FFFFFF',
    letterSpacing: -0.1,
  },
});

export default Toast;
