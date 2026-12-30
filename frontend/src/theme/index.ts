/**
 * Design tokens taken from the Figma/PDF design.
 * Colours are in `palettes.ts` (light + dark) and are read with the `useColors()` hook.
 * Spacing, radius and fonts never change with the theme, so they are plain constants here.
 */
export { darkColors, lightColors, type Palette } from './palettes';
export { useColors, useScheme, useStyles } from './useTheme';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;
