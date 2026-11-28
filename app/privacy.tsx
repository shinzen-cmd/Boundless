import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { THEME } from '../constants/theme';

const SECTIONS = [
  {
    title: '1. Private by Design',
    body: 'Boundless is built as a quiet, private space for two. Details you choose to add — your display name, city, important dates, messages, voice notes, photos, and letters — are used solely to keep your shared space in sync with your linked partner.',
  },
  {
    title: '2. Device Permissions',
    body: 'Permissions for your camera, photo library, microphone, notifications, and optional device lock are requested only when you use those features and can be changed anytime in your device settings.',
  },
  {
    title: '3. No Ads or Data Selling',
    body: 'We never sell, rent, or trade your personal details or shared memories with advertisers or outside parties.',
  },
  {
    title: '4. Protected Access',
    body: 'Your shared space is accessible only through your signed-in account and the single partner you choose to link with.',
  },
  {
    title: '5. Your Control',
    body: 'You can edit your details, unlink your partner connection, or request permanent removal of your account and shared content at any time.',
  },
  {
    title: '6. Contact',
    body: 'Questions or deletion requests can be sent anytime to support@boundlessapp.co.',
  },
];

export default function PrivacyPolicyScreen() {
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
        <Text style={styles.headerTitle}>Privacy Policy</Text>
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
          <Text style={styles.docTitle}>Your Privacy</Text>
          <Text style={styles.docSubtitle}>
            A private space kept strictly between the two of you.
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
