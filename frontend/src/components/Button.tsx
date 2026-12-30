import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { fonts, radius, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';
import { DirIcon } from '@/components/DirIcon';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'text';
  disabled?: boolean;
  /** Show a small arrow after the title, like "Continue →". */
  arrow?: boolean;
  /** Shows a spinner and ignores taps (e.g. while paying). */
  loading?: boolean;
  /** Small icon before the title. */
  icon?: keyof typeof Ionicons.glyphMap;
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled: disabledProp,
  arrow,
  loading,
  icon,
}: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const disabled = disabledProp || loading;
  const isPrimary = variant === 'primary';
  const textColor = isPrimary ? (disabled ? colors.disabledText : colors.onPrimary) : colors.primaryText;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        isPrimary && styles.primary,
        isPrimary && disabled && styles.primaryDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={textColor} />
        ) : (
          icon && <Ionicons name={icon} size={18} color={textColor} />
        )}
        <AppText style={[styles.title, { color: textColor }]}>{title}</AppText>
        {arrow && <DirIcon name="arrow-forward" size={18} color={textColor} />}
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    base: { height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: colors.primary },
    primaryDisabled: { backgroundColor: colors.disabled },
    pressed: { opacity: 0.85 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontFamily: fonts.semibold, fontSize: 16 },
  });
