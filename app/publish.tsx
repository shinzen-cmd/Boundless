import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from '../utils/storage';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import { apiPublishStatus, apiUploadFile } from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import { THEME } from '../constants/theme';
import { useDemoStore } from '../stores/useDemoStore';
import { showToast } from '../components/ui/Toast';

export default function PublishScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [text, setText] = useState('');
  const [image, setImage] = useState<any>(null);
  const [publishing, setPublishing] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const addDemoMoment = useDemoStore((state) => state.addMoment);

  useEffect(() => {
    SecureStore.getItemAsync('couple_app_user').then((s) => {
      if (s) {
        try {
          setCurrentUser(JSON.parse(s));
        } catch {
          // ignore
        }
      }
    });
  }, []);

  const pickImage = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        setImage(res.assets[0]);
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 3600);
    }
  };

  const takePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showToast('Camera permission is required to capture a photo.', 'error');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        setImage(res.assets[0]);
      }
    } catch (e: any) {
      showToast(formatAppError(e, 'media'), 'error', 3600);
    }
  };

  const handlePublish = async () => {
    if (!text.trim() && !image) {
      showToast('Add a note or choose a photo first.', 'info');
      return;
    }
    if (!currentUser?.id) return;

    setPublishing(true);
    try {
      if (currentUser.id === 'demo-user-1') {
        addDemoMoment({
          id: `demo-moment-${Date.now()}`,
          user_id: currentUser.id,
          text: text.trim(),
          image_url: image?.uri || null,
          created_at: new Date().toISOString(),
        });
        showToast('Moment shared', 'success');
        router.back();
        return;
      }

      let imageUrl: string | null = null;
      if (image) {
        imageUrl = await apiUploadFile('photos', image.uri, 'image/jpeg');
      }

      await apiPublishStatus(
        currentUser.id,
        text.trim(),
        imageUrl,
        currentUser.partner_id || undefined,
        currentUser.name || undefined
      );
      showToast('Moment shared', 'success');
      router.back();
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 10 }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.closeBtn}
          activeOpacity={0.75}
        >
          <X size={18} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New Moment</Text>
        <TouchableOpacity
          onPress={handlePublish}
          disabled={publishing || (!text.trim() && !image)}
          style={[
            styles.publishBtn,
            (!text.trim() && !image) && { opacity: 0.45 },
          ]}
          activeOpacity={0.85}
        >
          {publishing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.publishBtnText}>Share</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.composerCard}>
          <TextInput
            style={styles.input}
            placeholder="Write a brief note for your partner..."
            placeholderTextColor={THEME.colors.inkMuted}
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
          />

          {image && (
            <View style={styles.imagePreviewWrap}>
              <Image
                source={{ uri: image.uri }}
                style={styles.previewImg}
                contentFit="cover"
              />
              <TouchableOpacity
                style={styles.removeImgBtn}
                onPress={() => setImage(null)}
              >
                <X size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.hairline} />

          <View style={styles.mediaBtnsRow}>
            <TouchableOpacity
              style={styles.mediaBtn}
              onPress={pickImage}
              activeOpacity={0.8}
            >
              <ImageIcon size={16} color={THEME.colors.ink} />
              <Text style={styles.mediaBtnText}>Photo library</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.mediaBtn}
              onPress={takePhoto}
              activeOpacity={0.8}
            >
              <Camera size={16} color={THEME.colors.ink} />
              <Text style={styles.mediaBtnText}>Camera</Text>
            </TouchableOpacity>
          </View>
        </View>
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
    paddingBottom: 14,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.colors.surface,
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
  publishBtn: {
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  publishBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13.5,
  },
  body: {
    padding: 18,
  },
  composerCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 18,
    ...THEME.shadow.card,
  },
  input: {
    fontSize: 15.5,
    color: THEME.colors.ink,
    minHeight: 130,
    textAlignVertical: 'top',
    lineHeight: 23,
  },
  imagePreviewWrap: {
    position: 'relative',
    marginTop: 12,
  },
  previewImg: {
    width: '100%',
    height: 230,
    borderRadius: THEME.radii.inner,
    backgroundColor: THEME.colors.surfaceMuted,
  },
  removeImgBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(20, 20, 19, 0.72)',
    borderRadius: 14,
    padding: 6,
  },
  hairline: {
    height: 1,
    backgroundColor: THEME.colors.border,
    marginVertical: 14,
  },
  mediaBtnsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  mediaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.bg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: THEME.radii.pill,
    gap: 7,
  },
  mediaBtnText: {
    color: THEME.colors.ink,
    fontWeight: '600',
    fontSize: 13,
  },
});
