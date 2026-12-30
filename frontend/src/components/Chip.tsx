import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { radius, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

type Props = {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
};

/** Small pill button used for choosing one option from a few (e.g. fuel type, sort order). */
export function Chip({ label, icon, selected, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const fg = selected ? colors.onChipActive : colors.text;
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      {icon && <Ionicons name={icon} size={16} color={fg} />}
      <AppText style={{ color: fg }}>{label}</AppText>
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 40,
      paddingHorizontal: 16,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipSelected: { backgroundColor: colors.chipActive, borderColor: colors.chipActive },
  });
