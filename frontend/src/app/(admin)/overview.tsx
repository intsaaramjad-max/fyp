import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { DirIcon } from '@/components/DirIcon';

export default function OverviewScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const q = useResource<{ stats: Record<string, number> }>('/admin/stats', 15000);
  const s = q.data?.stats;
  return (
    <Screen edges={['top']}>
      <AppText variant="title" style={styles.title}>
        Overview
      </AppText>
      <Status query={q} />
      {s && (
        <>
          <View style={styles.grid}>
            <Kpi
              label="Active requests"
              value={String(s.activeRequests)}
              sub={s.totalRequests + ' total'}
              good
            />
            <Kpi label="Mechanics" value={String(s.totalMechanics)} sub={s.approvedMechanics + ' approved'} />
            <Kpi label="Drivers" value={String(s.totalDrivers)} sub={s.totalUsers + ' accounts'} />
            <Kpi
              label="Average rating"
              value={String(s.averageRating)}
              sub={s.completedRequests + ' completed'}
            />
          </View>
          <AppText variant="caption" style={styles.section}>
            NEEDS ATTENTION
          </AppText>
          <View style={styles.list}>
            <Attention
              icon="id-card-outline"
              title="Verifications pending"
              sub="Review documents"
              count={s.pendingVerification}
              onPress={() => router.push('/admin/verifications')}
            />
            <Attention
              icon="time-outline"
              title="Active requests"
              sub="View requests"
              count={s.activeRequests}
              border
              onPress={() => router.push('/requests')}
            />
          </View>
        </>
      )}
    </Screen>
  );
}
function Kpi({ label, value, sub, good }: { label: string; value: string; sub: string; good?: boolean }) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.kpi}>
      <AppText variant="caption">{label}</AppText>
      <AppText style={styles.kpiValue}>{value}</AppText>
      <AppText variant="caption" style={good && { color: colors.success }}>
        {sub}
      </AppText>
    </View>
  );
}

function Attention({
  icon,
  title,
  sub,
  count,
  border,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub: string;
  count: number;
  border?: boolean;
  onPress: () => void;
}): ReactNode {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <Pressable onPress={onPress} style={[styles.row, border && styles.border]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={20} color={colors.warning} />
      </View>
      <View style={styles.flex}>
        <AppText variant="heading">{title}</AppText>
        <AppText variant="caption">{sub}</AppText>
      </View>
      <View style={styles.count}>
        <AppText style={styles.countText}>{count}</AppText>
      </View>
      <DirIcon name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    title: { marginBottom: spacing.lg },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginVertical: spacing.lg },
    kpi: {
      width: '47.8%',
      gap: 2,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    kpiValue: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32 },
    section: { fontFamily: fonts.semibold, letterSpacing: 0.5, marginBottom: spacing.sm },
    list: {
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.lg,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14 },
    border: { borderTopWidth: 1, borderTopColor: colors.border },
    rowIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: colors.warningTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    count: {
      minWidth: 28,
      height: 28,
      paddingHorizontal: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.warningTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { fontFamily: fonts.bold, color: colors.warning },
  });
