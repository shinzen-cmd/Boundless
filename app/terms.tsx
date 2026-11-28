import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { THEME } from '../constants/theme';

const SECTIONS = [
  {
    title: '1. Using Boundless',
    body: 'By creating an account or using Boundless, you agree to these terms and confirm that you meet the minimum legal age required in your region.',
  },
  {
    title: '2. Your Shared Space',
    body: 'Linking with a partner is voluntary and mutual. Messages, photos, letters, voice notes, and dates you share inside Boundless become visible to your linked partner.',
  },
  {
    title: '3. Your Content',
    body: 'You retain full ownership of everything you write, photograph, or record. Boundless uses it solely to display and preserve your shared space.',
  },
  {
    title: '4. Respectful Use',
    body: 'Please use Boundless responsibly. Attempting unauthorized access to another space, harassing others, or sharing unlawful material is prohibited.',
  },
  {
    title: '5. Availability',
    body: 'We aim to keep Boundless reliable and may refine or update features from time to time. The app is provided on an as-available basis.',
  },
  {
    title: '6. Account Removal & Contact',
    body: 'You can unlink your connection or stop using Boundless anytime. For account deletion or support inquiries, reach us at support@boundlessapp.co.',
  },
];

export default function TermsScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
        >
          <ArrowLeft size={19} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Terms & Conditions</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.introBlock}>
          <Text style={styles.docTitle}>Terms of Use</Text>
          <Text style={styles.docSubtitle}>
            Simple guidelines for your shared space on Boundless.
          </Text>
          <Text style={styles.updatedText}>Updated November 2026</Text>
        </View>

        <View style={styles.card}>
          {SECTIONS.map((section, idx) => (
            <View
              key={section.title}
              style={[
                styles.section,
                idx < SECTIONS.length - 1 && styles.sectionBorder,
              ]}
            >
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionBody}>{section.body}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
    width: 40,
    height: 40,
    borderRadius: 20,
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
  introBlock: {
    marginBottom: 16,
  },
  docTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 25,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 6,
  },
  docSubtitle: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 20,
  },
  updatedText: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    fontWeight: '500',
    marginTop: 8,
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    paddingHorizontal: 18,
    paddingVertical: 4,
    ...THEME.shadow.card,
  },
  section: {
    paddingVertical: 16,
  },
  sectionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: THEME.colors.ink,
    marginBottom: 5,
  },
  sectionBody: {
    fontSize: 13.5,
    color: THEME.colors.inkSecondary,
    lineHeight: 21,
  },
});
