import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { useColors, useStyles, type Palette } from '@/theme';

type Props = { active: boolean; bars?: number; color?: string; height?: number };

/** Row of bouncing bars that looks like a live audio level. Purely decorative. */
export function Waveform({ active, bars = 26, color: colorProp, height = 32 }: Props) {
  const colors = useColors();
  const color = colorProp ?? colors.primary;
  const styles = useStyles(createStyles);
  const [values] = useState(() => Array.from({ length: bars }, () => new Animated.Value(0.3)));

  useEffect(() => {
    if (!active) {
      values.forEach((v) => v.setValue(0.3));
      return;
    }
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, {
            toValue: 1,
            duration: 350 + ((i * 97) % 300),
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(v, {
            toValue: 0.2,
            duration: 350 + ((i * 53) % 300),
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, values]);

  return (
    <View style={[styles.row, { height }]}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, { height, backgroundColor: color, transform: [{ scaleY: v }] }]}
        />
      ))}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    bar: { width: 3, borderRadius: 2 },
  });
