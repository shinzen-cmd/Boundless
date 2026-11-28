import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PenTool } from 'lucide-react-native';
import { THEME } from '../constants/theme';

export const DOODLE_PREFIX = 'doodle:v1:';

export interface DoodleStroke {
  color: string;
  width: number;
  d: string;
}

export interface DoodlePayload {
  w: number;
  h: number;
  strokes: DoodleStroke[];
  caption?: string;
}

export function isDoodlePayload(text?: string | null): boolean {
  return Boolean(text && text.startsWith(DOODLE_PREFIX));
}

export function serializeDoodlePayload(payload: DoodlePayload): string {
  return `${DOODLE_PREFIX}${JSON.stringify(payload)}`;
}

export function parseDoodlePayload(text?: string | null): DoodlePayload | null {
  if (!text || !text.startsWith(DOODLE_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(DOODLE_PREFIX.length));
    if (!parsed || !Array.isArray(parsed.strokes)) return null;
    return {
      w: typeof parsed.w === 'number' && parsed.w > 0 ? parsed.w : 340,
      h: typeof parsed.h === 'number' && parsed.h > 0 ? parsed.h : 260,
      strokes: parsed.strokes,
      caption: typeof parsed.caption === 'string' ? parsed.caption : undefined,
    };
  } catch {
    return null;
  }
}

export function DoodlePreview({
  payload,
  compact = false,
}: {
  payload: string | DoodlePayload;
  compact?: boolean;
}) {
  const data = typeof payload === 'string' ? parseDoodlePayload(payload) : payload;
  if (!data) return null;

  return (
    <View style={[styles.frame, compact && styles.frameCompact]}>
      {!compact ? (
        <View style={styles.eyebrowRow}>
          <PenTool size={11} color={THEME.colors.brand} />
          <Text style={styles.eyebrow}>HANDWRITTEN NOTE</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.svgBox,
          { height: compact ? 84 : 210 },
        ]}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${data.w} ${data.h}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {data.strokes.map((s, idx) => (
            <Path
              key={idx}
              d={s.d}
              stroke={s.color || THEME.colors.ink}
              strokeWidth={s.width || 3.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </View>

      {!compact && data.caption ? (
        <Text style={styles.caption}>{data.caption}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: THEME.colors.surfaceWarm,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.inner,
    padding: 12,
  },
  frameCompact: {
    padding: 6,
    borderRadius: 9,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    color: THEME.colors.brand,
    letterSpacing: 1,
  },
  svgBox: {
    width: '100%',
    overflow: 'hidden',
  },
  caption: {
    fontFamily: THEME.fonts.serif,
    fontSize: 14,
    color: THEME.colors.ink,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    lineHeight: 20,
  },
});
