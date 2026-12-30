import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';

import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { Status, JobRow } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import type { Job } from '@/services/types';
import { spacing, useStyles } from '@/theme';

type Filter = 'all' | 'searching' | 'progress';

/** Screen 33 - All requests with filters. */
export default function RequestsScreen() {
  const styles = useStyles(createStyles);
  const q = useResource<{ requests: Job[] }>('/admin/requests', 12000);
  const requests = q.data?.requests || [];
  const [filter, setFilter] = useState<Filter>('all');

  const searching = requests.filter((r) => r.status === 'PENDING');
  const progress = requests.filter((r) => r.status === 'ACCEPTED' || r.status === 'IN_PROGRESS');
  const shown = filter === 'all' ? requests : filter === 'searching' ? searching : progress;

  return (
    <Screen edges={['top']}>
      <AppText variant="title" style={styles.title}>
        Requests
      </AppText>
      <View style={styles.chips}>
        <Chip label={`All ${requests.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip
          label={`Searching ${searching.length}`}
          selected={filter === 'searching'}
          onPress={() => setFilter('searching')}
        />
        <Chip
          label={`In progress ${progress.length}`}
          selected={filter === 'progress'}
          onPress={() => setFilter('progress')}
        />
      </View>

      <View style={styles.list}>
        <Status query={q} empty={!shown.length} />
        {shown.map((job) => (
          <JobRow job={job} key={job.id} />
        ))}
      </View>
    </Screen>
  );
}

const createStyles = () =>
  StyleSheet.create({
    title: { marginBottom: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
    list: { gap: spacing.md },
  });
