import { StyleSheet, View } from 'react-native';

import { useStyles, type Palette } from '@/theme';

/** Row of bars showing progress through a multi-step flow (e.g. 2 of 4). */
export function StepProgress({ step, total = 4 }: { step: number; total?: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row}>
      {Array.from({ length: total }).map((_, i) => (
        <View key={i} style={[styles.bar, i < step && styles.barDone]} />
      ))}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 6 },
    bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
    barDone: { backgroundColor: colors.primary },
  });
