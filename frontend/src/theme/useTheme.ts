import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useSettingsStore } from '@/store/settingsStore';
import { darkColors, lightColors, type Palette } from './palettes';

/** "light" or "dark". Follows the phone unless the user picked one in Settings (see settingsStore). */
export function useScheme(): 'light' | 'dark' {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const systemScheme = useColorScheme();
  if (themeMode === 'light' || themeMode === 'dark') return themeMode;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

/** The colour palette for the current scheme. Re-renders the screen when the scheme changes. */
export function useColors(): Palette {
  return useScheme() === 'dark' ? darkColors : lightColors;
}

/**
 * Builds a screen's styles for the current palette.
 * Usage: `const createStyles = (colors: Palette) => StyleSheet.create({...})` at the bottom of the file,
 * then `const styles = useStyles(createStyles)` inside the component.
 */
export function useStyles<T>(create: (colors: Palette) => T): T {
  const colors = useColors();
  return useMemo(() => create(colors), [create, colors]);
}
