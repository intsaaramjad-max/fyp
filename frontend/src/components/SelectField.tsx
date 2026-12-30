import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { useT, useIsRTL } from '@/i18n';
import { AppText } from './AppText';

type Props = {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
};

/** Dropdown: a field that opens a bottom sheet with a list of options. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select',
  icon,
  disabled,
}: Props) {
  const t = useT();
  const rtl = useIsRTL();
  const colors = useColors();
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.wrapper}>
      <AppText variant="label">{label}</AppText>

      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.box, disabled && styles.boxDisabled]}
      >
        {icon && <Ionicons name={icon} size={20} color={colors.textMuted} />}
        <AppText style={[styles.value, !value && { color: colors.textPlaceholder }]} numberOfLines={1}>
          {value || t(placeholder)}
        </AppText>
        <Ionicons name="chevron-down" size={20} color={colors.text} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { direction: rtl ? 'rtl' : 'ltr' }]}>
          <AppText variant="heading" style={styles.sheetTitle}>
            {label}
          </AppText>
          <FlatList
            data={options}
            keyExtractor={(item) => item}
            renderItem={({ item }) => {
              const selected = item === value;
              return (
                <Pressable
                  style={styles.option}
                  onPress={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                >
                  <AppText style={selected && { color: colors.primaryText }}>{item}</AppText>
                  {selected && <Ionicons name="checkmark" size={20} color={colors.primaryText} />}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 6, flex: 1 },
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
    boxDisabled: { opacity: 0.5 },
    value: { flex: 1, fontSize: 16 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
      maxHeight: '60%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xl,
    },
    sheetTitle: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    option: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: 14,
    },
  });
