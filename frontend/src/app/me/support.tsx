import { useState } from 'react';
import { Card, List, Status } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api } from '@/services/client';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';

export default function Support() {
  const [message, setMessage] = useState('');
  const q = useResource<{ tickets: { id: string; message: string; status: string }[] }>('/support/my');
  const { busy, run } = useAction();
  return (
    <Screen headerTitle="Help & support">
      <List>
        <TextField
          label="How can we help?"
          value={message}
          onChangeText={setMessage}
          maxLength={4000}
          multiline
        />
        <Button
          title="Send"
          loading={busy}
          disabled={!message.trim()}
          onPress={() =>
            run(async () => {
              await api('/support', 'POST', { message });
              setMessage('');
              q.refresh();
            })
          }
        />
        <Status query={q} />
        {q.data?.tickets.map((t) => (
          <Card key={t.id}>
            <Badge label={t.status} />
            <AppText>{t.message}</AppText>
          </Card>
        ))}
      </List>
    </Screen>
  );
}
