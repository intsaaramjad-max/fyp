import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useResource, useAction } from '@/hooks/useResource';
import { applyUser, useSession } from '@/services/session';
import { api } from '@/services/client';
import type { Job, User } from '@/services/types';
import { List, JobRow, Status } from '@/components/Live';
import { locate } from '@/services/location';
import { useMechanicStore } from '@/store/mechanicStore';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { dollars, initials } from '@/utils/format';

export default function JobsScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const user = useSession((s) => s.user);
  const displayName = user?.fullName || '';
  const online = !!user?.isAvailable;
  const { busy, run } = useAction();
  const [origin, setOrigin] = useState('');
  const radiusKm = useMechanicStore((s) => s.radiusKm);
  const mine = useResource<{ requests: Job[] }>('/requests/mechanic', 12000);
  const available = useResource<{ requests: Job[] }>(online ? '/requests/pending' + origin : '', 9000);
  const active = mine.data?.requests.filter((j) => ['IN_PROGRESS', 'ACCEPTED'].includes(j.status)) || [];
  const dispatchStatus = useResource<{ user:User }>(online ? '/auth/me' : '', 12000);
  const enabled = dispatchStatus.data?.user?.autoAccept ?? user?.autoAccept;
  const dispatch = (autoAccept: boolean, disable = false) => run(async () => {
    if (disable) {
      await api('/requests/dispatch', 'PATCH', { autoAccept:false });
      if (user) applyUser({ ...user, autoAccept:false });
      setOrigin('');
      dispatchStatus.refresh();
      return;
    }
    const point = await locate();
    await api('/requests/dispatch', 'PATCH', { ...point, radiusKm, autoAccept });
    setOrigin('?lat=' + point.latitude + '&lng=' + point.longitude + '&radiusKm=' + radiusKm);
    if (user) applyUser({ ...user, autoAccept });
    dispatchStatus.refresh();
  });
  const today =
    mine.data?.requests.filter(
      (j) =>
        j.status === 'COMPLETED' &&
        new Date(j.completedAt || '').toDateString() === new Date().toDateString(),
    ) || [];
  const todayAmount = today.reduce((sum, j) => sum + Number(j.cost), 0);
  const todayJobs = today.length;
  return (
    <Screen edges={['top']}>
      <View style={styles.top}>
        <View style={styles.avatar}>
          <AppText style={styles.avatarText}>{initials(displayName)}</AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="heading">{displayName}</AppText>
          <View style={styles.verified}>
            <Ionicons name="checkmark-circle" size={14} color={colors.success} />
            <AppText variant="caption">Verified mechanic</AppText>
          </View>
        </View>
      </View>

      <View style={[styles.card, styles.onlineCard, !online && styles.offlineCard]}>
        <View style={styles.flex}>
          <AppText variant="heading" style={{ color: online ? colors.success : colors.text }}>
            {online ? 'You’re online' : 'You’re offline'}
          </AppText>
          <AppText variant="caption">
            {online ? `Matching requests` : 'Go online to receive job requests'}
          </AppText>
        </View>
        <Switch
          value={online}
          disabled={busy || active.length > 0}
          onValueChange={(isAvailable) =>
            run(async () =>
              applyUser((await api<{ user: User }>('/profile/availability', 'PATCH', { isAvailable })).user),
            )
          }
          trackColor={{ true: colors.success }}
        />
      </View>

      <View style={styles.stats}>
        <View style={[styles.card, styles.stat]}>
          <AppText variant="caption">Today</AppText>
          <AppText style={styles.statValue}>{dollars(todayAmount)}</AppText>
          <AppText variant="caption">{todayJobs} jobs</AppText>
        </View>
        <View style={[styles.card, styles.stat]}>
          <AppText variant="caption">Active jobs</AppText>
          <AppText style={styles.statValue}>{active.length}</AppText>
        </View>
      </View>
      <List>
        <Status query={mine} />
        {active.map((job) => (
          <JobRow job={job} key={job.id} />
        ))}
        {online && (
          <>
            <AppText variant="heading">Incoming requests</AppText>
            <AppText variant="caption">Use GPS for nearby alerts. Auto-accept takes one matching job within 15 minutes.</AppText>
            <Button title={enabled ? 'Turn off auto-accept' : 'Auto-accept next nearby job'}
              disabled={!enabled && !!active.length} loading={busy} variant="text" onPress={() => dispatch(!enabled, !!enabled)} />
            <Button
              title={origin ? 'Show all matching requests' : 'Find jobs nearby'}
              variant="text"
              loading={busy}
              onPress={() =>
                origin ? setOrigin('') : dispatch(!!enabled)
              }
            />
            <Status query={available} empty={!available.data?.requests.length} />
            {available.data?.requests.map((job) => (
              <JobRow job={job} key={job.id} />
            ))}
          </>
        )}
      </List>
    </Screen>
  );
}
const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
    verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    card: {
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    onlineCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.successTint,
      borderColor: colors.successBorder,
    },
    offlineCard: { backgroundColor: colors.surface, borderColor: colors.border },
    stats: { flexDirection: 'row', gap: spacing.md, marginVertical: spacing.md },
    stat: { flex: 1, gap: 2 },
    statValue: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: colors.text },
  });
