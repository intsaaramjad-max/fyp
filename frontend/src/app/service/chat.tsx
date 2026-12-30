import { useLocalSearchParams } from 'expo-router';
import { useState, useEffect } from 'react';
import { View } from 'react-native';
import { List, Status } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api, report } from '@/services/client';
import { useSession } from '@/services/session';
import { useColors } from '@/theme';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';

type Message = { id: string; senderId: string; isRead?: boolean; text: string; createdAt: string };
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useSession((s) => s.user?.id);
  const c = useColors();
  const q = useResource<{ messages: Message[] }>('/chat/' + id, 4500);
  const [text, setText] = useState('');
  const { busy, run } = useAction();
  useEffect(() => {
    const messageIds = q.data?.messages.filter(m => m.senderId !== me && !m.isRead).slice(0,100).map(m => m.id);
    if (me && messageIds?.length) api('/chat/' + id + '/read', 'PATCH', { messageIds }).catch(report);
  }, [q.data, me, id]);
  const send = () =>
    run(async () => {
      if (!text.trim()) return;
      await api('/chat', 'POST', { requestId: id, text: text.trim() });
      setText('');
      q.refresh();
    });
  return (
    <Screen
      headerTitle="Chat"
      footer={
        <>
          <TextField
            label="Message"
            editable={!busy}
            value={text}
            maxLength={2000}
            onChangeText={setText}
            onSubmitEditing={send}
          />
          <Button title="Send" icon="send" loading={busy} disabled={!text.trim()} onPress={send} />
        </>
      }
    >
      <List>
        <Status query={q} empty={!q.data?.messages.length} />
        {q.data?.messages.map((m) => (
          <View
            key={m.id}
            style={{
              backgroundColor: m.senderId === me ? c.primaryTint : c.surface,
              alignSelf: m.senderId === me ? 'flex-end' : 'flex-start',
              padding: 14,
              borderRadius: 16,
              maxWidth: '88%',
            }}
          >
            <AppText raw>{m.text}</AppText>
            {m.senderId === me && <AppText variant="caption">{m.isRead ? 'Read' : 'Sent'}</AppText>}
            <AppText variant="caption">{new Date(m.createdAt).toLocaleString()}</AppText>
          </View>
        ))}
      </List>
    </Screen>
  );
}
