/**
 * Boundless 2.0 - Clean, Warm & Romantic Light Color Palette
 * Matches original Boundless prototype
 */

export const Colors = {
  // Primary - Warm Coral & Rose tones
  primary: {
    50: '#FFF5F5',
    100: '#FED7D7',
    200: '#FEB2B2',
    300: '#FFA3A3',
    400: '#FF8585',
    500: '#FF6B6B', // Primary Coral
    600: '#E05555', // Primary Pressed
    700: '#C53030', // Primary Deep
    800: '#9B2C2C',
    900: '#742A2A',
    DEFAULT: '#FF6B6B',
  },

  // Backgrounds - Clean, warm off-white canvas
  background: {
    primary: '#FAFAFA',   // Clean warm off-white canvas
    secondary: '#F5F5F5', // Soft gray layer
    tertiary: '#FFFFFF',  // Elevated sections
    subtle: '#F0F0F0',    // Subtle surface contrast
    DEFAULT: '#FAFAFA',
  },

  // Surfaces - Crisp white cards, modals, and blush containers
  surface: {
    card: '#FFFFFF',
    cardElevated: '#FFFFFF',
    cardHighlight: '#FFF5F5',
    input: '#F9F9F9',
    modal: '#FFFFFF',
    border: '#FED7D7',
    borderLight: '#FCA5A5',
    divider: '#FED7D7',
    DEFAULT: '#FFFFFF',
  },

  // Text - Charcoal & crisp neutral hierarchy
  text: {
    primary: '#1A1A1A',   // Deep charcoal
    secondary: '#6B7280', // Slate gray
    muted: '#9CA3AF',     // Soft placeholder / helper
    subtle: '#9CA3AF',    // Faded text
    inverse: '#FAFAFA',   // Light text
    accent: '#FF6B6B',    // Coral highlight text
    DEFAULT: '#1A1A1A',
  },

  // Accents - Warm romantic tones
  accent: {
    coral: '#FF6B6B',
    deepCoral: '#C53030',
    blush: '#FFF5F5',
    roseBorder: '#FED7D7',
    roseGold: '#E8A598',
    softPink: '#F8B4D9',
    champagne: '#F7E7CE',
    lavender: '#C084FC',
    gold: '#F59E0B',
    crimson: '#FF6B6B',
  },

  // Status indicators
  status: {
    success: '#22C55E',
    successBg: '#F0FDF4',
    error: '#EF4444',
    errorBg: '#FEF2F2',
    warning: '#F59E0B',
    warningBg: '#FFFBEB',
    info: '#38BDF8',
    infoBg: '#F0F9FF',
  },

  // Linear Gradient Presets for expo-linear-gradient
  gradients: {
    // Primary romantic actions & buttons
    romanticHero: ['#FF6B6B', '#E05555', '#C53030'] as const,
    passionRed: ['#FF6B6B', '#E05555'] as const,

    // Rich warm light background gradients
    darkRomantic: ['#FFF0F0', '#FAFAFA'] as const,
    intimateGaze: ['#FFF5F5', '#FAFAFA', '#FAFAFA'] as const,

    // Surface & card gradients
    cardDark: ['#FFFFFF', '#FFF5F5'] as const,
    cardElevated: ['#FFFFFF', '#FFF5F5'] as const,

    // Accents & luxury effects
    roseGoldShimmer: ['#F8B4D9', '#E8A598', '#D48174'] as const,
    champagneGlow: ['#F7E7CE', '#E8A598'] as const,

    // Subtle ambient overlays
    softRoseGlow: ['rgba(255, 107, 107, 0.15)', 'rgba(255, 107, 107, 0)'] as const,
    darkVignette: ['rgba(250, 250, 250, 0)', 'rgba(250, 250, 250, 0.95)'] as const,
    glassOverlay: ['rgba(255, 255, 255, 0.9)', 'rgba(255, 255, 255, 0.6)'] as const,
  },
} as const;

export type ColorTheme = typeof Colors;
export default Colors;
