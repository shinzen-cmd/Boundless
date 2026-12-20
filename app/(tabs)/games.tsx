import React from 'react';
import { View } from 'react-native';
import { THEME } from '../../constants/theme';

/**
 * Placeholder screen for the "Play" tab. Tapping the tab opens the full-screen
 * games hub (`/play`) directly, so this view is never normally visible.
 */
export default function GamesTabPlaceholder() {
  return <View style={{ flex: 1, backgroundColor: THEME.colors.bg }} />;
}
