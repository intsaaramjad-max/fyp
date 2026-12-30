import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { IssueCard } from '@/components/IssueCard';
import { RequestScreen } from '@/components/RequestScreen';
import { ISSUES } from '@/constants/issues';
import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import { useRequestStore } from '@/store/requestStore';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { vehicleTitle } from '@/utils/format';
import { DirIcon } from '@/components/DirIcon';

/** Screen 11 - Request step 1: what is the problem? */
export default function IssueScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const vehicle = useActiveVehicle();
  const issue = useRequestStore((s) => s.issue);
  const patch = useRequestStore((s) => s.patch);

  // Show the 6 issues as rows of two.
  const rows = [0, 2, 4].map((i) => ISSUES.slice(i, i + 2));

  return (
    <RequestScreen
      step={1}
      stepName="Issue"
      onClose={() => router.replace('/home')}
      footer={<Button title="Continue" disabled={!issue} onPress={() => router.push('/request/details')} />}
    >
      <Pressable style={styles.vehicle} onPress={() => router.push('/me/vehicles')}>
        <Ionicons name="car-outline" size={18} color={colors.text} />
        <AppText style={styles.flex}>For: {vehicleTitle(vehicle)}</AppText>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>

      <AppText variant="heading" style={styles.title}>
        What’s the problem?
      </AppText>

      <View style={styles.grid}>
        {rows.map((row, i) => (
          <View key={i} style={styles.row}>
            {row.map((item) => (
              <IssueCard
                key={item.id}
                issue={item}
                selected={issue === item.id}
                onPress={() => patch({ issue: item.id })}
              />
            ))}
          </View>
        ))}
      </View>

      <Pressable style={styles.ai} onPress={() => router.push('/ai/diagnose')}>
        <Ionicons name="sparkles-outline" size={18} color={colors.primaryText} />
        <AppText variant="link" style={styles.flex}>
          Not sure? Let AI diagnose it
        </AppText>
        <DirIcon name="chevron-forward" size={18} color={colors.primaryText} />
      </Pressable>
    </RequestScreen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    vehicle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.segmentTrack,
    },
    title: { fontSize: 20, marginTop: spacing.lg, marginBottom: spacing.md },
    grid: { gap: spacing.md },
    row: { flexDirection: 'row', gap: spacing.md },
    ai: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primaryTint,
    },
  });
