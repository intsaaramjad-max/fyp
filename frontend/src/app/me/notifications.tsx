import { Card, List, Status } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api } from '@/services/client';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';

type Notice = { id: string; title: string; body: string; createdAt: string; isRead: boolean };
export default function Notifications() {
  const q = useResource<{ notifications: Notice[] }>('/notifications');
  const { run, busy } = useAction();
  const mark = (suffix: string) =>
    run(async () => {
      await api('/notifications/' + suffix, 'PATCH');
      q.refresh();
    });
  return (
    <Screen headerTitle="Notifications">
      <List>
        <Button title="Mark all read" variant="text" loading={busy} onPress={() => mark('read-all')} />
        <Status query={q} empty={!q.data?.notifications.length} />
        {q.data?.notifications.map((n) => (
          <Card key={n.id} onPress={() => mark(n.id + '/read')}>
            {!n.isRead && <Badge label="New" tone="primary" />}
            <AppText variant="heading">{n.title}</AppText>
            <AppText>{n.body}</AppText>
            <AppText variant="caption">{new Date(n.createdAt).toLocaleString()}</AppText>
          </Card>
        ))}
      </List>
    </Screen>
  );
}
