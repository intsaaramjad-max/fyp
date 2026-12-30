import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { List, JobRow, Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import type { Job } from '@/services/types';
import { Segmented } from '@/components/Segmented';
import { spacing, useStyles } from '@/theme';
const TABS = [
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'past', label: 'Past' },
] as const;

export default function ActivityScreen() {
  const styles = useStyles(createStyles);
  const [tab, setTab] = useState<'ongoing' | 'past'>('ongoing');
  const query = useResource<{ requests: Job[] }>('/requests/driver', 8000);
  const items = query.data?.requests.filter(
    (j) => ['COMPLETED', 'CANCELLED'].includes(j.status) === (tab === 'past'),
  );
  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <AppText variant="title">Activity</AppText>
      </View>
      <Segmented options={TABS} value={tab} onChange={setTab} />
      <List>
        <Status query={query} empty={!items?.length} />
        {items?.map((j) => (
          <JobRow key={j.id} job={j} />
        ))}
      </List>
    </Screen>
  );
}
const createStyles = () =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
      marginBottom: spacing.lg,
    },
  });
