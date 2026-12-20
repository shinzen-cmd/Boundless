import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  StyleSheet,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Plus,
  Heart,
  Bookmark,
  MapPin,
  Trash2,
  X,
  Camera,
  Check,
} from 'lucide-react-native';
import * as SecureStore from '../../utils/storage';
import {
  apiGetMe,
  apiGetSharedAlbum,
  apiAddAlbumPhoto,
  apiUpdateAlbumPhoto,
  apiDeleteAlbumPhoto,
  apiUploadFile,
} from '../../lib/supabase/api';
import { formatAppError } from '../../lib/errors';
import { useDemoStore, DemoAlbumPhoto } from '../../stores/useDemoStore';
import { THEME } from '../../constants/theme';
import { showToast } from '../ui/Toast';

const ALBUM_FILTERS = ['All', 'Favorites', 'Together', 'Trips', 'Everyday'] as const;
const COLLECTION_CHOICES = ['Together', 'Trips', 'Everyday'] as const;

export function SharedAlbumView() {
  const [user, setUser] = useState<any>(null);
  const [filter, setFilter] = useState<string>('All');
  const [selectedPhoto, setSelectedPhoto] = useState<any>(null);

  // Add photo modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [draftUri, setDraftUri] = useState<string | null>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftCollection, setDraftCollection] = useState<string>('Together');
  const [draftYearbook, setDraftYearbook] = useState(true);
  const [uploading, setUploading] = useState(false);

  const demoPhotos = useDemoStore((state) => state.albumPhotos);
  const addDemoPhoto = useDemoStore((state) => state.addAlbumPhoto);
  const toggleDemoFavorite = useDemoStore((state) => state.toggleAlbumFavorite);
  const toggleDemoYearbook = useDemoStore((state) => state.toggleAlbumYearbook);
  const deleteDemoPhoto = useDemoStore((state) => state.deleteAlbumPhoto);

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

  const { data: serverPhotos = [], refetch } = useQuery({
    queryKey: ['sharedAlbum', user?.id, user?.partner_id],
    queryFn: () =>
      user?.id ? apiGetSharedAlbum(user.id, user.partner_id) : [],
    enabled: !!user?.id && !isDemo,
  });

  const photos = isDemo ? demoPhotos : serverPhotos;

  const filteredPhotos = useMemo(() => {
    if (filter === 'All') return photos;
    if (filter === 'Favorites') return photos.filter((p: any) => p.is_favorite);
    return photos.filter((p: any) => p.collection === filter);
  }, [photos, filter]);

  const handlePickPhoto = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        setDraftUri(res.assets[0].uri);
        setDraftCaption('');
        setDraftLocation(user?.home_city || '');
        setDraftCollection('Together');
        setDraftYearbook(true);
        setShowAddModal(true);
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 4000);
    }
  };

  const handleSavePhoto = async () => {
    if (!draftUri || uploading) return;

    if (isDemo || !user?.id) {
      const item: DemoAlbumPhoto = {
        id: `demo-album-${Date.now()}`,
        user_id: user?.id || 'demo-user-1',
        image_url: draftUri,
        caption: draftCaption.trim() || null,
        location: draftLocation.trim() || null,
        collection: draftCollection,
        taken_at: new Date().toISOString(),
        is_favorite: false,
        in_yearbook: draftYearbook,
        created_at: new Date().toISOString(),
      };
      addDemoPhoto(item);
      setShowAddModal(false);
      setDraftUri(null);
      showToast('Added to Shared Album', 'success');
      return;
    }

    setUploading(true);
    try {
      const uploadedUrl = await apiUploadFile('photos', draftUri, 'image/jpeg');
      await apiAddAlbumPhoto({
        userId: user.id,
        partnerId: user.partner_id,
        imageUrl: uploadedUrl,
        caption: draftCaption.trim() || null,
        location: draftLocation.trim() || null,
        collection: draftCollection,
        inYearbook: draftYearbook,
      });
      setShowAddModal(false);
      setDraftUri(null);
      refetch();
      showToast('Added to Shared Album', 'success');
    } catch (e: any) {
      showToast(formatAppError(e, 'storage'), 'error', 4000);
    } finally {
      setUploading(false);
    }
  };

  const handleToggleFavorite = async (photo: any) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    if (isDemo || String(photo.id).startsWith('demo-')) {
      toggleDemoFavorite(photo.id);
      setSelectedPhoto((prev: any) =>
        prev?.id === photo.id ? { ...prev, is_favorite: !prev.is_favorite } : prev
      );
      return;
    }
    const nextVal = !photo.is_favorite;
    setSelectedPhoto((prev: any) =>
      prev?.id === photo.id ? { ...prev, is_favorite: nextVal } : prev
    );
    apiUpdateAlbumPhoto(photo.id, { is_favorite: nextVal })
      .then(() => refetch())
      .catch((e) => showToast(formatAppError(e), 'error', 3600));
  };

  const handleToggleYearbook = async (photo: any) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    const nextVal = !photo.in_yearbook;
    showToast(
      nextVal ? 'Featured in Yearbook' : 'Removed from Yearbook',
      'info'
    );
    if (isDemo || String(photo.id).startsWith('demo-')) {
      toggleDemoYearbook(photo.id);
      setSelectedPhoto((prev: any) =>
        prev?.id === photo.id ? { ...prev, in_yearbook: nextVal } : prev
      );
      return;
    }
    setSelectedPhoto((prev: any) =>
      prev?.id === photo.id ? { ...prev, in_yearbook: nextVal } : prev
    );
    apiUpdateAlbumPhoto(photo.id, { in_yearbook: nextVal })
      .then(() => refetch())
      .catch((e) => showToast(formatAppError(e), 'error', 3600));
  };

  const handleDeletePhoto = async (photo: any) => {
    if (isDemo || String(photo.id).startsWith('demo-')) {
      deleteDemoPhoto(photo.id);
      setSelectedPhoto(null);
      showToast('Photo removed', 'info');
      return;
    }
    try {
      await apiDeleteAlbumPhoto(photo.id);
      setSelectedPhoto(null);
      refetch();
      showToast('Photo removed', 'info');
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    }
  };

  return (
    <View style={styles.root}>
      {/* Collection Filter + Add */}
      <View style={styles.topActionsRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersScroll}
        >
          {ALBUM_FILTERS.map((cat) => {
            const active = filter === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setFilter(cat)}
                style={[styles.filterChip, active && styles.filterChipActive]}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && styles.filterTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity
          style={styles.addBtn}
          onPress={handlePickPhoto}
          activeOpacity={0.85}
        >
          <Plus size={14} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.gridScroll}
        showsVerticalScrollIndicator={false}
      >
        {filteredPhotos.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconBox}>
              <Camera size={22} color={THEME.colors.brand} strokeWidth={1.75} />
            </View>
            <Text style={styles.emptyTitle}>No photos in this collection</Text>
            <Text style={styles.emptyBody}>
              Add everyday snapshots, dates, and trips to curate your shared album.
            </Text>
            <TouchableOpacity
              style={styles.emptyCta}
              onPress={handlePickPhoto}
              activeOpacity={0.85}
            >
              <Plus size={14} color="#FFFFFF" />
              <Text style={styles.emptyCtaText}>Add a photo</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredPhotos.map((photo: any) => (
              <TouchableOpacity
                key={photo.id}
                style={styles.tile}
                onPress={() => setSelectedPhoto(photo)}
                activeOpacity={0.88}
              >
                <Image
                  source={{ uri: photo.image_url }}
                  style={styles.tileImg}
                  contentFit="cover"
                  transition={200}
                />

                <View style={styles.tileTopBadges}>
                  {photo.in_yearbook ? (
                    <View style={styles.tileBadge}>
                      <Bookmark
                        size={11}
                        color={THEME.colors.brand}
                        fill={THEME.colors.brand}
                      />
                    </View>
                  ) : null}
                  {photo.is_favorite ? (
                    <View style={styles.tileBadge}>
                      <Heart
                        size={11}
                        color={THEME.colors.brand}
                        fill={THEME.colors.brand}
                      />
                    </View>
                  ) : null}
                </View>

                <View style={styles.tileMeta}>
                  <Text style={styles.tileDate}>
                    {format(new Date(photo.taken_at || photo.created_at), 'MMM d')}
                    {photo.location ? ` · ${photo.location}` : ''}
                  </Text>
                  {photo.caption ? (
                    <Text style={styles.tileCaption} numberOfLines={2}>
                      {photo.caption}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Lightbox Modal */}
      <Modal
        visible={!!selectedPhoto}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPhoto(null)}
      >
        {selectedPhoto ? (
          <View style={styles.lightboxOverlay}>
            <View style={styles.lightboxCard}>
              <View style={styles.lightboxHeader}>
                <View style={styles.collectionPill}>
                  <Text style={styles.collectionPillText}>
                    {selectedPhoto.collection || 'Together'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSelectedPhoto(null)}
                  style={styles.closeModalBtn}
                >
                  <X size={16} color={THEME.colors.ink} />
                </TouchableOpacity>
              </View>

              <Image
                source={{ uri: selectedPhoto.image_url }}
                style={styles.lightboxImage}
                contentFit="cover"
              />

              {selectedPhoto.caption ? (
                <Text style={styles.lightboxCaption}>
                  {selectedPhoto.caption}
                </Text>
              ) : null}

              <View style={styles.lightboxMetaRow}>
                {selectedPhoto.location ? (
                  <View style={styles.locTag}>
                    <MapPin size={12} color={THEME.colors.inkSecondary} />
                    <Text style={styles.locText}>{selectedPhoto.location}</Text>
                  </View>
                ) : null}
                <Text style={styles.lightboxDate}>
                  {format(
                    new Date(selectedPhoto.taken_at || selectedPhoto.created_at),
                    'MMMM d, yyyy'
                  )}
                </Text>
              </View>

              <View style={styles.lightboxActions}>
                <TouchableOpacity
                  style={[
                    styles.actionPill,
                    selectedPhoto.is_favorite && styles.actionPillActive,
                  ]}
                  onPress={() => handleToggleFavorite(selectedPhoto)}
                >
                  <Heart
                    size={14}
                    color={
                      selectedPhoto.is_favorite
                        ? THEME.colors.brand
                        : THEME.colors.inkSecondary
                    }
                    fill={
                      selectedPhoto.is_favorite
                        ? THEME.colors.brand
                        : 'transparent'
                    }
                  />
                  <Text
                    style={[
                      styles.actionPillText,
                      selectedPhoto.is_favorite && { color: THEME.colors.brand },
                    ]}
                  >
                    Favorite
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionPill,
                    selectedPhoto.in_yearbook && styles.actionPillActive,
                  ]}
                  onPress={() => handleToggleYearbook(selectedPhoto)}
                >
                  <Bookmark
                    size={14}
                    color={
                      selectedPhoto.in_yearbook
                        ? THEME.colors.brand
                        : THEME.colors.inkSecondary
                    }
                    fill={
                      selectedPhoto.in_yearbook
                        ? THEME.colors.brand
                        : 'transparent'
                    }
                  />
                  <Text
                    style={[
                      styles.actionPillText,
                      selectedPhoto.in_yearbook && { color: THEME.colors.brand },
                    ]}
                  >
                    Yearbook
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.deleteIconBtn}
                  onPress={() => handleDeletePhoto(selectedPhoto)}
                >
                  <Trash2 size={15} color={THEME.colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </Modal>

      {/* Add Photo Details Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={styles.lightboxOverlay}>
          <View style={styles.lightboxCard}>
            <View style={styles.lightboxHeader}>
              <Text style={styles.addModalTitle}>Add to Shared Album</Text>
              <TouchableOpacity
                onPress={() => setShowAddModal(false)}
                style={styles.closeModalBtn}
              >
                <X size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            {draftUri ? (
              <Image
                source={{ uri: draftUri }}
                style={styles.draftThumb}
                contentFit="cover"
              />
            ) : null}

            <TextInput
              style={styles.modalInput}
              placeholder="Write a memory or caption..."
              placeholderTextColor={THEME.colors.inkMuted}
              value={draftCaption}
              onChangeText={setDraftCaption}
            />

            <TextInput
              style={styles.modalInput}
              placeholder="Location (optional)"
              placeholderTextColor={THEME.colors.inkMuted}
              value={draftLocation}
              onChangeText={setDraftLocation}
            />

            <View style={styles.collectionPickRow}>
              {COLLECTION_CHOICES.map((c) => {
                const selected = draftCollection === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setDraftCollection(c)}
                    style={[
                      styles.filterChip,
                      selected && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        selected && styles.filterTextActive,
                      ]}
                    >
                      {c}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.yearbookToggleRow}
              onPress={() => setDraftYearbook((y) => !y)}
              activeOpacity={0.8}
            >
              <Text style={styles.yearbookToggleLabel}>
                Feature in Editorial Yearbook
              </Text>
              <View
                style={[
                  styles.checkBox,
                  draftYearbook && styles.checkBoxActive,
                ]}
              >
                {draftYearbook ? <Check size={12} color="#FFFFFF" /> : null}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.savePhotoBtn, uploading && { opacity: 0.6 }]}
              onPress={handleSavePhoto}
              disabled={uploading}
              activeOpacity={0.85}
            >
              {uploading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.savePhotoText}>Save to Album</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 8,
    marginBottom: 12,
  },
  filtersScroll: {
    gap: 7,
    paddingRight: 6,
  },
  filterChip: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  filterChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: THEME.radii.pill,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  gridScroll: {
    paddingHorizontal: 18,
    paddingBottom: 42,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  tile: {
    width: '48%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    overflow: 'hidden',
    position: 'relative',
    ...THEME.shadow.card,
  },
  tileImg: {
    width: '100%',
    height: 155,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  tileTopBadges: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    gap: 5,
  },
  tileBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileMeta: {
    padding: 11,
  },
  tileDate: {
    fontSize: 10.5,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  tileCaption: {
    fontSize: 12.5,
    color: THEME.colors.ink,
    lineHeight: 17,
    marginTop: 3,
  },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 28,
    alignItems: 'center',
    marginTop: 8,
    ...THEME.shadow.card,
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '500',
    color: THEME.colors.ink,
  },
  emptyBody: {
    fontSize: 13,
    color: THEME.colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 5,
    marginBottom: 16,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: THEME.radii.pill,
  },
  emptyCtaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 16, 20, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  lightboxCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    padding: 16,
    ...THEME.shadow.elevated,
  },
  lightboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  collectionPill: {
    backgroundColor: THEME.colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.radii.pill,
  },
  collectionPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: THEME.colors.brand,
  },
  closeModalBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '100%',
    height: 260,
    borderRadius: THEME.radii.inner,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  lightboxCaption: {
    fontFamily: THEME.fonts.serif,
    fontSize: 16,
    color: THEME.colors.ink,
    lineHeight: 23,
    marginTop: 12,
  },
  lightboxMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  locTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locText: {
    fontSize: 12,
    color: THEME.colors.inkSecondary,
    fontWeight: '500',
  },
  lightboxDate: {
    fontSize: 12,
    color: THEME.colors.inkMuted,
  },
  lightboxActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  actionPillActive: {
    backgroundColor: THEME.colors.accentSoft,
    borderColor: THEME.colors.borderStrong,
  },
  actionPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.colors.inkSecondary,
  },
  deleteIconBtn: {
    marginLeft: 'auto',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addModalTitle: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  draftThumb: {
    width: '100%',
    height: 150,
    borderRadius: THEME.radii.inner,
    marginBottom: 12,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  modalInput: {
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: THEME.colors.ink,
    marginBottom: 10,
  },
  collectionPickRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  yearbookToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.control,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 14,
  },
  yearbookToggleLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: THEME.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  savePhotoBtn: {
    backgroundColor: THEME.colors.brand,
    borderRadius: THEME.radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  savePhotoText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
