import { Platform } from 'react-native';

export const THEME = {
  colors: {
    bg: '#FBF2F4',           // Soft candlelit petal blush canvas
    webBackdrop: '#F0DEE2',  // Warm muted rose studio surround
    surface: '#FFFDFD',      // Warm silk porcelain white cards
    surfaceMuted: '#F5E6EA', // Dusty blush inputs & chips
    surfaceWarm: '#F9EAEF',  // Pressed-rose stationery for envelopes
    ink: '#2A1C20',          // Deep rose-espresso primary text
    inkSecondary: '#755E64', // Dusty mauve-taupe secondary text
    inkMuted: '#A69096',     // Soft rose-stone metadata & placeholders
    border: '#EED9DF',       // Delicate floral hairline border
    borderStrong: '#DFC1CA', // Emphasized floral hairline
    brand: '#BD5568',        // Editorial floral rose primary accent
    accent: '#BD5568',       // Floral rose secondary highlights
    accentDark: '#9D3F51',
    accentSoft: '#FAE9EE',
    success: '#3B8462',      // Emerald presence dot / connected state
    successSoft: '#ECF5F0',
    danger: '#B83B4A',
    dangerSoft: '#FCEBEE',
  },
  gradients: {
    hero: ['#FFF9FA', '#F9E6EC', '#FDF1F4'] as const,
    velvet: ['#CA5E73', '#AE475B', '#923548'] as const,
    parchment: ['#FFF9FA', '#F8E7EC'] as const,
    chatMe: ['#C85D72', '#A84256'] as const,
    blushGlow: ['#FDF2F5', '#F7DFE6'] as const,
  },
  fonts: {
    sans: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      web: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }) as string,
    serif: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      web: 'Georgia, "Times New Roman", serif',
    }) as string,
    mono: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    }) as string,
  },
  radii: {
    card: 18,
    inner: 14,
    control: 12,
    pill: 999,
  },
  shadow: {
    card: {
      shadowColor: '#4A2530',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 1,
    },
    elevated: {
      shadowColor: '#4A2530',
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
      elevation: 3,
    },
  },
} as const;
