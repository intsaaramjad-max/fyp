import { View, Pressable } from 'react-native';
import type { ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { AppText } from './AppText';
import { Badge } from './Badge';
import { useColors, radius, spacing } from '@/theme';
import type { Job } from '@/services/types';
import { money } from '@/utils/format';

export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const c = useColors();
  const style = {
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: c.surface,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: radius.lg,
  };
  return onPress ? (
    <Pressable onPress={onPress} style={style}>{children}</Pressable>
  ) : (
    <View style={style}>{children}</View>
  );
}
export function List({ children }: { children: ReactNode }) {
  return <View style={{ gap: spacing.md, marginVertical: spacing.lg }}>{children}</View>;
}
export function Status({
  query,
  empty,
}: {
  query: { error: string; data?: unknown; refresh: () => void };
  empty?: boolean;
}) {
  if (query.error)
    return (
      <AppText variant="link" onPress={query.refresh}>
        {query.error} · Retry
      </AppText>
    );
  if (!query.data) return <AppText variant="subtitle">Loading…</AppText>;
  return empty ? <AppText variant="subtitle">Nothing here yet.</AppText> : null;
}
export function address(j: Job) {
  const loc = j.location;
  return [
    loc?.address,
    loc?.latitude != null && loc?.longitude != null ? [loc.latitude, loc.longitude].join(', ') : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
export function JobRow({ job, onPress }: { job: Job; onPress?: () => void }) {
  const router = useRouter();
  return (
    <Card onPress={onPress || (() => router.push({ pathname: '/service/details', params: { id: job.id } }))}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{job.serviceType}</AppText>
        </View>
        <Badge label={job.status.replace('_', ' ')} />
      </View>
      <AppText variant="caption">{new Date(job.createdAt).toLocaleString()}</AppText>
      <AppText>{address(job)}</AppText>
      {!!job.mechanicName && <AppText>{job.mechanicName}</AppText>}
      {job.distanceKm != null && <AppText>{job.distanceKm} km</AppText>}
      {job.status === 'COMPLETED' && (
        <AppText>
          {money(job.totalAmount)} · {job.paymentStatus}
        </AppText>
      )}
      <AppText variant="link">Details →</AppText>
    </Card>
  );
}
