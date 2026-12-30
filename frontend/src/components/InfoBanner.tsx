import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

/** Light-blue box with an info icon, used for small helper messages. */
export function InfoBanner({ text }: { text: string }) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.box}>
      <Ionicons name="information-circle-outline" size={20} color={colors.info} />
      <AppText variant="caption" style={styles.text}>
        {text}
      </AppText>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.infoBorder,
      backgroundColor: colors.infoTint,
    },
    text: { flex: 1, color: colors.text },
  });
