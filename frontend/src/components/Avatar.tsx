import { StyleSheet, View } from 'react-native';

import { fonts, radius, useStyles, type Palette } from '@/theme';
import { initials } from '@/utils/format';
import { AppText } from './AppText';

/** Round avatar with the person's initials. */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.circle, { width: size, height: size }]}>
      <AppText style={[styles.text, { fontSize: size * 0.36 }]}>{initials(name)}</AppText>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    circle: {
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { fontFamily: fonts.semibold, color: colors.primaryText },
  });
