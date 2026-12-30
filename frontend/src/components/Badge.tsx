import { StyleSheet, View } from 'react-native';

import { fonts, radius, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

type Props = {
  label: string;
  tone?: 'success' | 'primary' | 'warning' | 'danger' | 'neutral' | 'info';
  /** Show a small coloured dot before the label. */
  dot?: boolean;
};

const tones = (colors: Palette) => ({
  success: { bg: colors.successTint, fg: colors.success },
  primary: { bg: colors.primaryTint, fg: colors.primaryText },
  warning: { bg: colors.warningTint, fg: colors.warning },
  danger: { bg: colors.dangerTint, fg: colors.danger },
  neutral: { bg: colors.segmentTrack, fg: colors.textMuted },
  info: { bg: colors.infoTint, fg: colors.info },
});

/** Small rounded status label, e.g. "• 8 min" or "• Searching". */
export function Badge({ label, tone = 'success', dot = true }: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const { bg, fg } = tones(colors)[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {dot && <View style={[styles.dot, { backgroundColor: fg }]} />}
      <AppText style={[styles.text, { color: fg }]}>{label}</AppText>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
    },
    dot: { width: 6, height: 6, borderRadius: radius.pill },
    text: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  });
