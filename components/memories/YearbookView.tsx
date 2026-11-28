import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Share,
} from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { differenceInDays, format } from 'date-fns';
import {
  Bookmark,
  Check,
  Heart,
  Mail,
  Share2,
  ArrowRight,
} from 'lucide-react-native';
import * as SecureStore from '../../utils/storage';
import {
  apiGetBucketList,
  apiGetLoveJarNotes,
  apiGetMe,
  apiGetSharedAlbum,
} from '../../lib/supabase/api';
import { useDemoStore } from '../../stores/useDemoStore';
import { useReunionStore } from '../../stores/useReunionStore';
import { THEME } from '../../constants/theme';
import { stripEmojis } from '../../utils/demoUser';
import { showToast } from '../ui/Toast';

export function YearbookView({
  onNavigateSection,
}: {
  onNavigateSection: (section: 'letters' | 'album' | 'yearbook') => void;
}) {
  const [user, setUser] = useState<any>(null);

  const demoNotes = useDemoStore((state) => state.notes);
  const demoAlbum = useDemoStore((state) => state.albumPhotos);
  const demoBucket = useDemoStore((state) => state.bucketList);
  const storeAnniversary = useReunionStore((state) => state.anniversaryDate);

  const loadUser = useCallback(() => {
    SecureStore.getItemAsync('couple_app_user').then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        setUser(parsed);
        if (parsed.id && parsed.id !== 'demo-user-1') {
          apiGetMe(parsed.id).then(setUser).catch(() => {});
        }
      } catch {
        // ignore
      }
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUser();
    }, [loadUser])
  );

  const isDemo = user?.id === 'demo-user-1';

  const { data: serverNotes = [] } = useQuery({
    queryKey: ['loveJar', user?.id],
    queryFn: () => (user?.id ? apiGetLoveJarNotes(user.id) : []),
    enabled: !!user?.id && !isDemo,
  });

  const { data: serverAlbum = [] } = useQuery({
    queryKey: ['sharedAlbum', user?.id, user?.partner_id],
    queryFn: () => (user?.id ? apiGetSharedAlbum(user.id, user.partner_id) : []),
    enabled: !!user?.id && !isDemo,
  });

  const { data: serverBucket = [] } = useQuery({
    queryKey: ['bucketList', user?.id, user?.partner_id],
    queryFn: () => (user?.id ? apiGetBucketList(user.id, user.partner_id) : []),
    enabled: !!user?.id && !isDemo,
  });

  const notes = isDemo ? demoNotes : serverNotes;
  const photos = isDemo ? demoAlbum : serverAlbum;
  const bucketItems = isDemo ? demoBucket : serverBucket;

  const myName = user?.name || 'You';
  const partnerName = user?.partner_name || 'Partner';
  const effectiveAnniversary = storeAnniversary || user?.anniversary_date || null;

  const daysTogether = useMemo(() => {
    if (!effectiveAnniversary) return null;
    const d = new Date(effectiveAnniversary);
    if (Number.isNaN(d.getTime())) return null;
    return Math.max(0, differenceInDays(new Date(), d));
  }, [effectiveAnniversary]);

  const pinnedLetters = useMemo(() => {
    const unlocked = notes.filter(
      (n: any) => !n.unlock_at || new Date(n.unlock_at).getTime() <= Date.now()
    );
    const pinned = unlocked.filter((n: any) => n.is_pinned);
    return pinned.length > 0 ? pinned : unlocked.filter((n: any) => !n.is_sealed || n.opened_at).slice(0, 2);
  }, [notes]);

  const featuredPhotos = useMemo(() => {
    const curated = photos.filter((p: any) => p.in_yearbook || p.is_favorite);
    return curated.length > 0 ? curated.slice(0, 4) : photos.slice(0, 4);
  }, [photos]);

  const completedDreams = useMemo(
    () => bucketItems.filter((b: any) => b.completed),
    [bucketItems]
  );

  const handleShareYearbook = async () => {
    const editionYear = new Date().getFullYear();
    const lines = [
      `Boundless Yearbook — ${editionYear} Edition`,
      `${myName} & ${partnerName}`,
      daysTogether !== null ? `${daysTogether} days together` : '',
      `Letters saved: ${notes.length}`,
      `Album memories: ${photos.length}`,
      `Shared dreams completed: ${completedDreams.length}`,
      '',
      pinnedLetters[0]
        ? `Featured note: "${pinnedLetters[0].content}"`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(lines);
      showToast('Yearbook summary copied', 'info');
      return;
    }

    try {
      await Share.share({ message: lines });
    } catch {
      await Clipboard.setStringAsync(lines);
      showToast('Yearbook summary copied', 'info');
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollBody}
      showsVerticalScrollIndicator={false}
    >
      {/* Editorial Stationery Cover */}
      <View style={styles.coverOuter}>
        <View style={styles.coverInner}>
          <Text style={styles.editionEyebrow}>
            BOUNDLESS YEARBOOK · {new Date().getFullYear()} EDITION
          </Text>
          <View style={styles.coverHeartRule}>
            <View style={styles.coverRule} />
            <Heart
              size={14}
              color={THEME.colors.brand}
              fill={THEME.colors.brand}
            />
            <View style={styles.coverRule} />
          </View>
          <Text style={styles.coverNames}>
            {myName} & {partnerName}
          </Text>
          {effectiveAnniversary ? (
            <Text style={styles.coverSince}>
              Together since {format(new Date(effectiveAnniversary), 'MMMM d, yyyy')}
            </Text>
          ) : (
            <Text style={styles.coverSince}>A private record of two</Text>
          )}

          <View style={styles.statsStrip}>
            <View style={styles.statCell}>
              <Text style={styles.statVal}>
                {daysTogether !== null ? daysTogether : '--'}
              </Text>
              <Text style={styles.statLbl}>Days</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statVal}>{notes.length}</Text>
              <Text style={styles.statLbl}>Letters</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statVal}>{photos.length}</Text>
              <Text style={styles.statLbl}>Photos</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statVal}>{completedDreams.length}</Text>
              <Text style={styles.statLbl}>Dreams</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Chapter I: Highlighted Moments */}
      <View style={styles.chapterSection}>
        <View style={styles.chapterHeader}>
          <Text style={styles.chapterEyebrow}>CHAPTER I · PHOTOGRAPHS</Text>
          <TouchableOpacity onPress={() => onNavigateSection('album')}>
            <Text style={styles.chapterLink}>Open Album</Text>
          </TouchableOpacity>
        </View>

        {featuredPhotos.length === 0 ? (
          <View style={styles.emptyChapterCard}>
            <Text style={styles.emptyChapterText}>
              Bookmark photos inside Shared Album to curate this spread.
            </Text>
          </View>
        ) : (
          <View style={styles.spreadGrid}>
            {featuredPhotos.map((p: any, index: number) => (
              <View
                key={p.id}
                style={[
                  styles.spreadCard,
                  index === 0 && styles.spreadCardHero,
                ]}
              >
                <Image
                  source={{ uri: p.image_url }}
                  style={[
                    styles.spreadImg,
                    index === 0 && styles.spreadImgHero,
                  ]}
                  contentFit="cover"
                />
                <View style={styles.spreadCaptionWrap}>
                  <Text style={styles.spreadDate}>
                    {format(new Date(p.taken_at || p.created_at), 'MMM d, yyyy')}
                    {p.location ? ` · ${p.location}` : ''}
                  </Text>
                  {p.caption ? (
                    <Text style={styles.spreadCaption} numberOfLines={2}>
                      {p.caption}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Chapter II: Pinned Letters */}
      <View style={styles.chapterSection}>
        <View style={styles.chapterHeader}>
          <Text style={styles.chapterEyebrow}>CHAPTER II · KEPT WORDS</Text>
          <TouchableOpacity onPress={() => onNavigateSection('letters')}>
            <Text style={styles.chapterLink}>All Letters</Text>
          </TouchableOpacity>
        </View>

        {pinnedLetters.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyChapterCard}
            onPress={() => onNavigateSection('letters')}
            activeOpacity={0.8}
          >
            <Mail size={18} color={THEME.colors.brand} />
            <Text style={styles.emptyChapterText}>
              Tap the bookmark icon on any letter to pin it into your Yearbook.
            </Text>
          </TouchableOpacity>
        ) : (
          pinnedLetters.map((letter: any) => (
            <View key={letter.id} style={styles.quoteCard}>
              <View style={styles.quoteTopRow}>
                <Text style={styles.quoteCat}>
                  {stripEmojis(letter.category) || 'Anytime'}
                </Text>
                <Bookmark
                  size={13}
                  color={THEME.colors.brand}
                  fill={THEME.colors.brand}
                />
              </View>
              <Text style={styles.quoteBody}>"{letter.content}"</Text>
              <Text style={styles.quoteDate}>
                {format(new Date(letter.created_at), 'MMMM d, yyyy')}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Chapter III: Fulfilled Dreams */}
      <View style={styles.chapterSection}>
        <View style={styles.chapterHeader}>
          <Text style={styles.chapterEyebrow}>CHAPTER III · MILESTONES</Text>
          <TouchableOpacity onPress={() => router.push('/bucketlist' as any)}>
            <Text style={styles.chapterLink}>Bucket List</Text>
          </TouchableOpacity>
        </View>

        {completedDreams.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyChapterCard}
            onPress={() => router.push('/bucketlist' as any)}
          >
            <Text style={styles.emptyChapterText}>
              Checked-off Bucket List dates will be chronicled here.
            </Text>
            <ArrowRight size={14} color={THEME.colors.brand} />
          </TouchableOpacity>
        ) : (
          completedDreams.map((item: any) => (
            <View key={item.id} style={styles.milestoneRow}>
              <View style={styles.milestoneCheck}>
                <Check size={12} color="#FFFFFF" strokeWidth={2.5} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.milestoneTitle}>{item.title}</Text>
                {item.completed_at ? (
                  <Text style={styles.milestoneDate}>
                    Completed {format(new Date(item.completed_at), 'MMMM d, yyyy')}
                  </Text>
                ) : null}
              </View>
            </View>
          ))
        )}
      </View>

      <TouchableOpacity
        style={styles.shareBtn}
        onPress={handleShareYearbook}
        activeOpacity={0.85}
      >
        <Share2 size={15} color="#FFFFFF" />
        <Text style={styles.shareBtnText}>Share keepsake summary</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollBody: {
    paddingHorizontal: 18,
    paddingBottom: 44,
  },
  coverOuter: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 8,
    marginBottom: 20,
    ...THEME.shadow.card,
  },
  coverInner: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  editionEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: THEME.colors.brand,
  },
  coverHeartRule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '65%',
    marginVertical: 12,
  },
  coverRule: {
    flex: 1,
    height: 1,
    backgroundColor: THEME.colors.borderStrong,
  },
  coverNames: {
    fontFamily: THEME.fonts.serif,
    fontSize: 25,
    fontWeight: '600',
    color: THEME.colors.ink,
    textAlign: 'center',
  },
  coverSince: {
    fontSize: 12.5,
    color: THEME.colors.inkSecondary,
    marginTop: 4,
    marginBottom: 18,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    paddingTop: 14,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statVal: {
    fontFamily: THEME.fonts.serif,
    fontSize: 19,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  statLbl: {
    fontSize: 11,
    color: THEME.colors.inkMuted,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: THEME.colors.border,
  },
  chapterSection: {
    marginBottom: 20,
  },
  chapterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  chapterEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: THEME.colors.inkMuted,
  },
  chapterLink: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  spreadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  spreadCard: {
    width: '48.3%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.inner,
    overflow: 'hidden',
    ...THEME.shadow.card,
  },
  spreadCardHero: {
    width: '100%',
  },
  spreadImg: {
    width: '100%',
    height: 120,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  spreadImgHero: {
    height: 200,
  },
  spreadCaptionWrap: {
    padding: 11,
  },
  spreadDate: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  spreadCaption: {
    fontFamily: THEME.fonts.serif,
    fontSize: 13.5,
    color: THEME.colors.ink,
    lineHeight: 19,
    marginTop: 3,
  },
  emptyChapterCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyChapterText: {
    flex: 1,
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    lineHeight: 18,
  },
  quoteCard: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 18,
    marginBottom: 10,
    ...THEME.shadow.card,
  },
  quoteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  quoteCat: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.brand,
    letterSpacing: 0.5,
  },
  quoteBody: {
    fontFamily: THEME.fonts.serif,
    fontSize: 16,
    color: THEME.colors.ink,
    lineHeight: 24,
  },
  quoteDate: {
    fontSize: 11,
    color: THEME.colors.inkMuted,
    marginTop: 10,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 14,
    marginBottom: 8,
  },
  milestoneCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: THEME.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milestoneTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  milestoneDate: {
    fontSize: 11.5,
    color: THEME.colors.inkMuted,
    marginTop: 2,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 14,
    marginTop: 6,
  },
  shareBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
