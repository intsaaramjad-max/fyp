import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { fonts, radius, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
};

/**
 * 6 boxes that look separate but are driven by ONE hidden TextInput.
 * That keeps typing, deleting and SMS auto-fill working natively.
 */
export function OtpInput({ value, onChange, length = 6 }: Props) {
  const styles = useStyles(createStyles);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <Pressable onPress={() => inputRef.current?.focus()}>
      <View style={styles.row}>
        {Array.from({ length }).map((_, i) => {
          const active = i === Math.min(value.length, length - 1);
          return (
            <View key={i} style={[styles.box, active && styles.boxActive]}>
              <AppText style={styles.digit}>{value[i] ?? ''}</AppText>
            </View>
          );
        })}
      </View>

      <TextInput
        ref={inputRef}
        autoFocus
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        caretHidden
        style={styles.hidden}
      />
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 8 },
    box: {
      flex: 1,
      height: 56,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    boxActive: { borderColor: colors.focus },
    digit: { fontFamily: fonts.semibold, fontSize: 22 },
    hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  });
