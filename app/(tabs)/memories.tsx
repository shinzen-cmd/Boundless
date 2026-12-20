import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { THEME } from '../../constants/theme';
import LettersScreen from './lovejar';
import { SharedAlbumView } from '../../components/memories/SharedAlbumView';
import { YearbookView } from '../../components/memories/YearbookView';

type MemoriesSection = 'letters' | 'album' | 'yearbook';

function normalizeSection(raw?: string): MemoriesSection {
  if (raw === 'album' || raw === 'yearbook' || raw === 'letters') {
    return raw;
  }
  return 'letters';
}

export default function MemoriesScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<MemoriesSection>(() =>
    normalizeSection(params.section)
  );

  useEffect(() => {
    if (params.section) {
      setSection(normalizeSection(params.section));
    }
  }, [params.section]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 14 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Memories</Text>
        <Text style={styles.subtitle}>
          Letters, shared album, and your yearbook
        </Text>
      </View>

      <View style={styles.segmentWrap}>
        {(
          [
            { key: 'letters', label: 'Letters' },
            { key: 'album', label: 'Album' },
            { key: 'yearbook', label: 'Yearbook' },
          ] as const
        ).map((item) => {
          const active = section === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              onPress={() => setSection(item.key)}
              activeOpacity={0.85}
            >
              <Text
                style={[styles.segmentText, active && styles.segmentTextActive]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {section === 'letters' ? (
        <View style={{ flex: 1 }}>
          <LettersScreen embedded />
        </View>
      ) : section === 'album' ? (
        <View style={{ flex: 1 }}>
          <SharedAlbumView />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <YearbookView onNavigateSection={setSection} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  header: {
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 27,
    fontWeight: '600',
    color: THEME.colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    marginTop: 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 18,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    padding: 3,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 9,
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
});
