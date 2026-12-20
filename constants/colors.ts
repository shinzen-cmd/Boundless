/**
 * Boundless — Warm Porcelain & Dusty Rose Editorial Color Palette
 */

export const Colors = {
  // Primary - Dusty Rose tones
  primary: {
    50: '#FDF8F8',
    100: '#FAE9EE',
    200: '#F5E6EA',
    300: '#EED9DF',
    400: '#DFC1CA',
    500: '#BD5568', // Primary Dusty Rose
    600: '#9D3F51', // Primary Pressed
    700: '#883444', // Primary Deep
    800: '#6D2735',
    900: '#4A2530',
    DEFAULT: '#BD5568',
  },

  // Backgrounds - Warm porcelain canvas
  background: {
    primary: '#FDF8F8',   // Warm porcelain canvas
    secondary: '#F9EAEF', // Pressed-rose blush layer
    tertiary: '#FFFFFF',  // Elevated white cards
    subtle: '#F5E6EA',    // Muted blush chips
    DEFAULT: '#FDF8F8',
  },

  // Surfaces - Porcelain cards, modals, and blush containers
  surface: {
    card: '#FFFFFF',
    cardElevated: '#FFFFFF',
    cardHighlight: '#F9EAEF',
    input: '#F5E6EA',
    modal: '#FFFFFF',
    border: '#EED9DF',
    borderLight: '#DFC1CA',
    divider: '#EED9DF',
    DEFAULT: '#FFFFFF',
  },

  // Text - Rose-espresso & mauve-taupe hierarchy
  text: {
    primary: '#2A1C20',   // Deep rose-espresso
    secondary: '#755E64', // Dusty mauve-taupe
    muted: '#A69096',     // Soft rose-stone
    subtle: '#A69096',    // Faded text
    inverse: '#FDF8F8',   // Light porcelain text
    accent: '#BD5568',    // Dusty rose highlight text
    DEFAULT: '#2A1C20',
  },

  // Accents - Warm romantic tones
  accent: {
    coral: '#BD5568',
    deepCoral: '#9D3F51',
    blush: '#F9EAEF',
    roseBorder: '#EED9DF',
    roseGold: '#CA5E73',
    softPink: '#FAE9EE',
    champagne: '#F5E6EA',
    lavender: '#A69096',
    gold: '#BD5568',
    crimson: '#B83B4A',
  },

  // Status indicators
  status: {
    success: '#3B8462',
    successBg: '#ECF5F0',
    error: '#B83B4A',
    errorBg: '#FCEBEE',
    warning: '#9D3F51',
    warningBg: '#F9EAEF',
    info: '#755E64',
    infoBg: '#F5E6EA',
  },

  // Linear Gradient Presets for expo-linear-gradient
  gradients: {
    // Primary romantic actions & buttons
    romanticHero: ['#CA5E73', '#BD5568', '#9D3F51'] as const,
    passionRed: ['#CA5E73', '#A84256'] as const,

    // Warm porcelain & blush background gradients
    darkRomantic: ['#FFF9FA', '#F9E6EC', '#FDF8F8'] as const,
    intimateGaze: ['#FDF8F8', '#F9EAEF', '#FDF8F8'] as const,

    // Surface & card gradients
    cardDark: ['#FFFFFF', '#F9EAEF'] as const,
    cardElevated: ['#FFFFFF', '#F9EAEF'] as const,

    // Accents & stationery shimmer
    roseGoldShimmer: ['#FAE9EE', '#F9EAEF', '#EED9DF'] as const,
    champagneGlow: ['#FFF9FA', '#F8E7EC'] as const,

    // Subtle ambient overlays
    softRoseGlow: ['rgba(189, 85, 104, 0.14)', 'rgba(189, 85, 104, 0)'] as const,
    darkVignette: ['rgba(253, 248, 248, 0)', 'rgba(253, 248, 248, 0.95)'] as const,
    glassOverlay: ['rgba(255, 255, 255, 0.92)', 'rgba(253, 248, 248, 0.72)'] as const,
  },
} as const;

export type ColorTheme = typeof Colors;
export default Colors;
