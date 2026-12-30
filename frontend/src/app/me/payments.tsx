import { List, JobRow, Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import { type Job } from '@/services/types';
import { Screen } from '@/components/Screen';

export default function Payments() {
  const q = useResource<{ requests: Job[] }>('/requests/driver');
  const items = q.data?.requests.filter((j) => j.status === 'COMPLETED');
  return (
    <Screen headerTitle="Payments">
      <List>
        <Status query={q} empty={!items?.length} />
        {items?.map((j) => (
          <JobRow key={j.id} job={j} />
        ))}
      </List>
    </Screen>
  );
}
