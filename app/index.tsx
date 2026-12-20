import React, { useEffect, useState, useRef } from 'react';
import { View, Text, Animated, Easing, StyleSheet, Platform } from 'react-native';
import * as SecureStore from '../utils/storage';
import { Redirect } from 'expo-router';
import { Heart } from 'lucide-react-native';
import {
  registerForLocalNotifications,
  scheduleDailyQuestionReminder,
} from '../utils/notifications';
import { THEME } from '../constants/theme';
import { DEMO_USER, DEMO_USER_VERSION } from '../utils/demoUser';
import { formatAppError } from '../lib/errors';

export default function Index() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  const logoScale = useRef(new Animated.Value(0.85)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;

  const triggerFadeOut = () => {
    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.ease),
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => setLoading(false));
  };

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';

    if (Platform.OS !== 'web') {
      Animated.sequence([
        Animated.parallel([
          Animated.spring(logoScale, {
            toValue: 1,
            tension: 60,
            friction: 9,
            useNativeDriver,
          }),
          Animated.timing(logoOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver,
          }),
        ]),
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.ease),
          useNativeDriver,
        }),
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: 320,
          useNativeDriver,
        }),
      ]).start();
    }

    const init = async () => {
      try {
        const stored = await SecureStore.getItemAsync('couple_app_user');
        let resolvedUser: any = null;
        if (stored) {
          try {
            resolvedUser = JSON.parse(stored);
          } catch {
            resolvedUser = null;
          }
        }

        const isDevWeb = __DEV__ && Platform.OS === 'web';
        if (isDevWeb) {
          if (
            !resolvedUser ||
            (resolvedUser.id === 'demo-user-1' &&
              resolvedUser.version !== DEMO_USER_VERSION)
          ) {
            await SecureStore.setItemAsync(
              'couple_app_user',
              JSON.stringify(DEMO_USER)
            ).catch(() => {});
            setUser(DEMO_USER);
          } else {
            setUser(resolvedUser);
          }
        } else if (!resolvedUser || resolvedUser.id === 'demo-user-1') {
          if (stored) {
            await SecureStore.deleteItemAsync('couple_app_user').catch(() => {});
          }
          setUser(null);
        } else {
          setUser(resolvedUser);
        }

        if (Platform.OS !== 'web') {
          registerForLocalNotifications()
            .then((granted) => {
              if (granted) {
                scheduleDailyQuestionReminder().catch(() => {});
              }
            })
            .catch(() => {});
        }
      } catch (e) {
        console.warn('Splash init error:', formatAppError(e));
        setUser(null);
      } finally {
        if (Platform.OS === 'web') {
          setLoading(false);
        } else {
          setTimeout(() => triggerFadeOut(), 650);
        }
      }
    };

    init();
  }, []);

  if (!loading) {
    if (user) {
      return <Redirect href={"/(tabs)/home" as any} />;
    }
    return <Redirect href={"/auth" as any} />;
  }

  return (
    <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
      <Animated.View
        style={[
          styles.logoWrap,
          {
            transform: [{ scale: logoScale }],
            opacity: logoOpacity,
          },
        ]}
      >
        <View style={styles.brandMark}>
          <Heart size={26} color="#FFFFFF" strokeWidth={2} />
        </View>
      </Animated.View>

      <Animated.Text style={[styles.title, { opacity: textOpacity }]}>
        Boundless
      </Animated.Text>

      <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
        Private space for two
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoWrap: {
    marginBottom: 18,
  },
  brandMark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...THEME.shadow.elevated,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 32,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  tagline: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    marginTop: 6,
    fontWeight: '500',
  },
});
