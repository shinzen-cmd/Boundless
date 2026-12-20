import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  PanResponder,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import { X, Undo2, Trash2, Check } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from '../utils/storage';
import { apiPublishStatus } from '../lib/supabase/api';
import { formatAppError } from '../lib/errors';
import { useDemoStore } from '../stores/useDemoStore';
import {
  DoodleStroke,
  serializeDoodlePayload,
} from '../components/DoodleCanvas';
import { THEME } from '../constants/theme';
import { showToast } from '../components/ui/Toast';

const INK_COLORS = [
  { label: 'Espresso', value: '#2A1C20' },
  { label: 'Rose', value: '#BD5568' },
  { label: 'Plum', value: '#7A3848' },
  { label: 'Mauve', value: '#755E64' },
  { label: 'Sage', value: '#3B8462' },
];

const BRUSH_WIDTHS = [
  { label: 'Fine', value: 2.5 },
  { label: 'Medium', value: 4.5 },
  { label: 'Bold', value: 7.5 },
];

export default function DoodleScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const addDemoMoment = useDemoStore((state) => state.addMoment);

  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [activePath, setActivePath] = useState<string>('');
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].value);
  const [strokeWidth, setStrokeWidth] = useState<number>(BRUSH_WIDTHS[1].value);
  const [caption, setCaption] = useState('');
  const [canvasSize, setCanvasSize] = useState({ w: 340, h: 280 });
  const [publishing, setPublishing] = useState(false);

  const currentPathRef = useRef<string>('');
  const inkColorRef = useRef<string>(inkColor);
  const strokeWidthRef = useRef<number>(strokeWidth);
  inkColorRef.current = inkColor;
  strokeWidthRef.current = strokeWidth;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const start = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        currentPathRef.current = start;
        setActivePath(start);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = `${currentPathRef.current} L ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        currentPathRef.current = next;
        setActivePath(next);
      },
      onPanResponderRelease: () => {
        const finished = currentPathRef.current;
        if (finished) {
          const stroke: DoodleStroke = {
            color: inkColorRef.current,
            width: strokeWidthRef.current,
            d: finished,
          };
          setStrokes((prev) => [...prev, stroke]);
        }
        currentPathRef.current = '';
        setActivePath('');
      },
      onPanResponderTerminate: () => {
        currentPathRef.current = '';
        setActivePath('');
      },
    })
  ).current;

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    currentPathRef.current = '';
    setActivePath('');
  };

  const handleSend = async () => {
    if (strokes.length === 0) {
      showToast('Draw a note or sketch before sharing.', 'info');
      return;
    }

    setPublishing(true);
    try {
      const payload = serializeDoodlePayload({
        w: Math.max(120, Math.round(canvasSize.w)),
        h: Math.max(120, Math.round(canvasSize.h)),
        strokes,
        caption: caption.trim() || undefined,
      });

      const stored = await SecureStore.getItemAsync('couple_app_user');
      const currentUser = stored ? JSON.parse(stored) : null;

      if (!currentUser?.id || currentUser.id === 'demo-user-1') {
        addDemoMoment({
          id: `demo-doodle-${Date.now()}`,
          user_id: currentUser?.id || 'demo-user-1',
          text: payload,
          image_url: null,
          created_at: new Date().toISOString(),
        });
        showToast('Handwritten note shared', 'success');
        router.back();
        return;
      }

      await apiPublishStatus(
        currentUser.id,
        payload,
        null,
        currentUser.partner_id || undefined,
        currentUser.name
      );
      queryClient.invalidateQueries({ queryKey: ['partnerStatus'] });
      showToast('Handwritten note shared', 'success');
      router.back();
    } catch (e: any) {
      showToast(formatAppError(e), 'error', 4000);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 14) },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.closeBtn}
          activeOpacity={0.75}
        >
          <X size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <Text style={styles.title}>Handwritten note</Text>
        <TouchableOpacity
          style={[
            styles.sendBtn,
            (strokes.length === 0 || publishing) && { opacity: 0.45 },
          ]}
          onPress={handleSend}
          disabled={strokes.length === 0 || publishing}
          activeOpacity={0.85}
        >
          {publishing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Check size={14} color="#FFFFFF" />
              <Text style={styles.sendBtnText}>Send</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Stationery Canvas */}
        <View
          style={[
            styles.canvasCard,
            Platform.OS === 'web'
              ? ({ touchAction: 'none', userSelect: 'none' } as any)
              : null,
          ]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setCanvasSize({ w: width, h: height });
            }
          }}
          {...panResponder.panHandlers}
        >
          {[0.25, 0.5, 0.75].map((ratio) => (
            <View
              key={ratio}
              pointerEvents="none"
              style={[styles.guideLine, { top: `${ratio * 100}%` as any }]}
            />
          ))}

          {strokes.length === 0 && !activePath ? (
            <View style={styles.canvasHintWrap} pointerEvents="none">
              <Text style={styles.canvasHint}>
                Write or draw something with your finger
              </Text>
            </View>
          ) : null}

          <Svg width="100%" height="100%">
            {strokes.map((s, idx) => (
              <Path
                key={idx}
                d={s.d}
                stroke={s.color}
                strokeWidth={s.width}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {activePath ? (
              <Path
                d={activePath}
                stroke={inkColor}
                strokeWidth={strokeWidth}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
        </View>

        {/* Ink & Brush Toolbar */}
        <View style={styles.toolbarCard}>
          <View style={styles.toolRow}>
            <Text style={styles.toolLabel}>INK</Text>
            <View style={styles.swatchesRow}>
              {INK_COLORS.map((c) => {
                const selected = inkColor === c.value;
                return (
                  <TouchableOpacity
                    key={c.value}
                    onPress={() => setInkColor(c.value)}
                    style={[
                      styles.swatch,
                      { backgroundColor: c.value },
                      selected && styles.swatchActive,
                    ]}
                    accessibilityLabel={c.label}
                  />
                );
              })}
            </View>

            <View style={styles.historyBtns}>
              <TouchableOpacity
                onPress={handleUndo}
                disabled={strokes.length === 0}
                style={[
                  styles.iconActionBtn,
                  strokes.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Undo2 size={16} color={THEME.colors.ink} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleClear}
                disabled={strokes.length === 0}
                style={[
                  styles.iconActionBtn,
                  strokes.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Trash2 size={16} color={THEME.colors.inkSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.toolDivider} />

          <View style={styles.toolRow}>
            <Text style={styles.toolLabel}>STROKE</Text>
            <View style={styles.brushRow}>
              {BRUSH_WIDTHS.map((b) => {
                const selected = strokeWidth === b.value;
                return (
                  <TouchableOpacity
                    key={b.label}
                    onPress={() => setStrokeWidth(b.value)}
                    style={[
                      styles.brushChip,
                      selected && styles.brushChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.brushChipText,
                        selected && styles.brushChipTextActive,
                      ]}
                    >
                      {b.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Optional 1-line Note */}
        <View style={styles.captionCard}>
          <TextInput
            style={styles.captionInput}
            placeholder="Add a quiet line below (optional)..."
            placeholderTextColor={THEME.colors.inkMuted}
            value={caption}
            onChangeText={(t) => setCaption(t.slice(0, 120))}
            maxLength={120}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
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
    paddingBottom: 12,
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: THEME.fonts.serif,
    fontSize: 18,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.brand,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: THEME.radii.pill,
  },
  sendBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  scrollBody: {
    padding: 18,
    paddingBottom: 40,
  },
  canvasCard: {
    height: 290,
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.card,
    overflow: 'hidden',
    position: 'relative',
    ...THEME.shadow.card,
  },
  guideLine: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: 'rgba(189, 85, 104, 0.10)',
  },
  canvasHintWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  canvasHint: {
    fontFamily: THEME.fonts.serif,
    fontSize: 15,
    color: THEME.colors.inkMuted,
    textAlign: 'center',
  },
  toolbarCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    padding: 14,
    marginTop: 14,
    ...THEME.shadow.card,
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toolLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: THEME.colors.inkMuted,
    width: 48,
  },
  swatchesRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: {
    borderColor: THEME.colors.ink,
    transform: [{ scale: 1.12 }],
  },
  historyBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolDivider: {
    height: 1,
    backgroundColor: THEME.colors.border,
    marginVertical: 11,
  },
  brushRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  brushChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  brushChipActive: {
    backgroundColor: THEME.colors.brand,
    borderColor: THEME.colors.brand,
  },
  brushChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME.colors.inkSecondary,
  },
  brushChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  captionCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.card,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 12,
    ...THEME.shadow.card,
  },
  captionInput: {
    fontSize: 14,
    color: THEME.colors.ink,
    paddingVertical: 10,
  },
});
