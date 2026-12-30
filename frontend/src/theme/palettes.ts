/**
 * The two colour palettes (light and dark). Every colour used in the app is a named token here,
 * so a screen never says "white" or "#1A1A1A" - it says "surface" or "text", and the palette decides.
 */
const light = {
  background: '#F6F6F2',
  surface: '#FFFFFF',

  primary: '#F4A523',
  primaryTint: '#FFF8EB',
  primaryText: '#B26B00',

  text: '#1A1A1A',
  textMuted: '#5F6368',
  textPlaceholder: '#9A9A94',
  onPrimary: '#1A1A1A',

  border: '#E6E6E0',
  focus: '#1A73E8',

  info: '#2B7DE9',
  infoTint: '#E9F4FF',
  infoBorder: '#CFE6FB',

  success: '#1E8A4C',
  successTint: '#E6F4EA',
  successBorder: '#BFE3CB',

  disabled: '#E4E4E0',
  disabledText: '#9A9A94',
  /** Dark pill / bubble in light mode (inverts in dark mode) and the text drawn on it. */
  chipActive: '#1A1A1A',
  onChipActive: '#FFFFFF',
  tabActive: '#FDEBC8',

  danger: '#C62828',
  dangerTint: '#FBE3E3',
  warning: '#E8590C',
  warningTint: '#FFEFE3',
  warningBorder: '#F6D5BD',
  primaryBorder: '#F4A523',
  segmentTrack: '#EEEEE9',

  mapGround: '#EEEEE9',
  mapBlock: '#E6E6E0',
  mapRoad: '#FFFFFF',
  /** Switch thumb, star outlines etc. */
  starEmpty: '#D6D6CF',
};

export type Palette = Record<keyof typeof light, string>;

const dark: Palette = {
  background: '#121211',
  surface: '#1D1D1B',

  primary: '#F4A523',
  primaryTint: '#2B2212',
  primaryText: '#F6B84D',

  text: '#F2F2EE',
  textMuted: '#A9ABAF',
  textPlaceholder: '#74756F',
  onPrimary: '#1A1A1A',

  border: '#2F2F2B',
  focus: '#5B9BFF',

  info: '#6AAEF5',
  infoTint: '#13253A',
  infoBorder: '#24476B',

  success: '#4CC27D',
  successTint: '#12281B',
  successBorder: '#1F5A37',

  disabled: '#2A2A27',
  disabledText: '#74756F',
  chipActive: '#F2F2EE',
  onChipActive: '#1A1A1A',
  tabActive: '#3A2E14',

  danger: '#F0625F',
  dangerTint: '#3A1C1C',
  warning: '#FF8A4C',
  warningTint: '#3A2314',
  warningBorder: '#5C3A22',
  primaryBorder: '#F4A523',
  segmentTrack: '#2A2A27',

  mapGround: '#232321',
  mapBlock: '#2C2C29',
  mapRoad: '#3A3A36',
  starEmpty: '#4A4A45',
};

export const lightColors: Palette = light;
export const darkColors: Palette = dark;
