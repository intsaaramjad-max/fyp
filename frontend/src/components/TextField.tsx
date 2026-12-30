import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { useT } from '@/i18n';
import { AppText } from './AppText';

type Props = TextInputProps & {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  hint?: string;
};

/** Labelled text input with a left icon and a blue focus border. */
export function TextField({ label, icon, hint, style, ...rest }: Props) {
  const colors = useColors();
  const t = useT();
  const styles = useStyles(createStyles);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <AppText variant="label">{label}</AppText>
      <View style={[styles.box, focused && styles.boxFocused]}>
        {icon && <Ionicons name={icon} size={20} color={colors.textMuted} />}
        <TextInput
          {...rest}
          placeholder={rest.placeholder ? t(rest.placeholder) : undefined}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.textPlaceholder}
          style={[styles.input, style]}
        />
      </View>
      {hint && <AppText variant="caption">{hint}</AppText>}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 6 },
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      height: 52,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    boxFocused: { borderColor: colors.focus },
    input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.text, padding: 0 },
  });
