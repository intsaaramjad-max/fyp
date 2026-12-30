import { Card, List, JobRow, Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import { type Job } from '@/services/types';
import { money } from '@/utils/format';
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';

export default function Earnings() {
  const q = useResource<{ requests: Job[] }>('/requests/mechanic');
  const items = q.data?.requests.filter((j) => j.status === 'COMPLETED') || [];
  return (
    <Screen edges={['top']}>
      <AppText variant="title">Earnings</AppText>
      <List>
        <Status query={q} />
        <Card>
          <AppText variant="subtitle">Service charges · {items.length} jobs</AppText>
          <AppText variant="title">{money(items.reduce((sum, j) => sum + Number(j.cost), 0))}</AppText>
          <AppText variant="caption">
            Cash confirmed ·{' '}
            {money(
              items.filter((j) => j.paymentStatus === 'PAID').reduce((sum, j) => sum + Number(j.cost), 0),
            )}
          </AppText>
        </Card>
        {items.map((j) => (
          <JobRow job={j} key={j.id} />
        ))}
      </List>
    </Screen>
  );
}
