import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

type Option<T extends string> = { value: T; label: string; icon?: keyof typeof Ionicons.glyphMap };

type Props<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** Two-way switch like "Car | Bike" or "Manual | Automatic". */
export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.track}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.item, active && styles.itemActive]}
          >
            {o.icon && <Ionicons name={o.icon} size={18} color={active ? colors.text : colors.textMuted} />}
            <AppText style={{ color: active ? colors.text : colors.textMuted }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: radius.md,
      backgroundColor: colors.segmentTrack,
    },
    item: {
      flex: 1,
      height: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderRadius: radius.sm,
    },
    itemActive: { backgroundColor: colors.surface },
  });
