import { Card, List, Status } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api } from '@/services/client';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';

export default function Support() {
  const q = useResource<{ tickets: { id: string; message: string; status: string; subject?: string }[] }>(
    '/support/all',
  );
  const { busy, run } = useAction();
  return (
    <Screen headerTitle="Support tickets">
      <List>
        <Status query={q} empty={!q.data?.tickets.length} />
        {q.data?.tickets.map((t) => (
          <Card key={t.id}>
            <Badge label={t.status} />
            <AppText variant="heading">{t.subject}</AppText>
            <AppText>{t.message}</AppText>
            {t.status !== 'RESOLVED' && (
              <Button
                title="Resolve"
                loading={busy}
                onPress={() =>
                  run(async () => {
                    await api('/support/' + t.id + '/status', 'PATCH', { status: 'RESOLVED' });
                    q.refresh();
                  })
                }
              />
            )}
          </Card>
        ))}
      </List>
    </Screen>
  );
}
