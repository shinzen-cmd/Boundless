import React, { useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ArrowLeft, Heart, Check } from 'lucide-react-native';
import * as SecureStore from '../utils/storage';
import { THEME } from '../constants/theme';
import releaseMeta from '../release.json';

export const SEEN_WHATS_NEW_KEY = 'boundless_last_seen_version';

export default function WhatsNewScreen() {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    SecureStore.setItemAsync(SEEN_WHATS_NEW_KEY, releaseMeta.version).catch(
      () => {}
    );
  }, []);

  const handleClose = () => {
    SecureStore.setItemAsync(SEEN_WHATS_NEW_KEY, releaseMeta.version).catch(
      () => {}
    );
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home' as any);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleClose}
          activeOpacity={0.75}
        >
          <ArrowLeft size={19} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>What's New</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={THEME.gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.badge}>
            <Heart
              size={11}
              color={THEME.colors.brand}
              fill={THEME.colors.brand}
            />
            <Text style={styles.badgeText}>
              VERSION {releaseMeta.version} · {releaseMeta.date.toUpperCase()}
            </Text>
          </View>
          <Text style={styles.heroTitle}>{releaseMeta.title}</Text>
          <Text style={styles.heroSub}>
            Every refinement in this release is built to make your private space
            calmer, warmer, and more dependable together.
          </Text>
        </LinearGradient>

        <View style={styles.listCard}>
          {(releaseMeta.highlights || []).map((item: any, idx: number) => (
            <View
              key={item.title}
              style={[
                styles.itemRow,
                idx < releaseMeta.highlights.length - 1 && styles.itemBorder,
              ]}
            >
              <View style={styles.checkDot}>
                <Check size={12} color="#FFFFFF" strokeWidth={2.5} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemDesc}>{item.description}</Text>
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={styles.continueBtn}
          onPress={handleClose}
          activeOpacity={0.86}
        >
          <Text style={styles.continueBtnText}>Continue to Boundless</Text>
        </TouchableOpacity>
      </ScrollView>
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
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    backgroundColor: THEME.colors.surface,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.colors.bg,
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
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  heroBanner: {
    borderRadius: THEME.radii.card,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    padding: 20,
    marginBottom: 16,
    ...THEME.shadow.card,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.brand,
  },
  heroTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 23,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  heroSub: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 20,
  },
  listCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    paddingHorizontal: 16,
    marginBottom: 18,
    ...THEME.shadow.card,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 15,
  },
  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  checkDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 3,
  },
  itemDesc: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    lineHeight: 19,
  },
  continueBtn: {
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  continueBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '600',
  },
});
