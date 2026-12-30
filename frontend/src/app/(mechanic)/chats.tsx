import { useRouter } from 'expo-router';
import { Card, List, Status, address } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import { type Job } from '@/services/types';
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';

export default function Chats() {
  const router = useRouter();
  const q = useResource<{ requests: Job[] }>('/requests/mechanic');
  return (
    <Screen edges={['top']}>
      <AppText variant="title">Chats</AppText>
      <List>
        <Status query={q} empty={!q.data?.requests.length} />
        {q.data?.requests.map((j) => (
          <Card key={j.id} onPress={() => router.push({ pathname: '/service/chat', params: { id: j.id } })}>
            <AppText variant="heading">{j.serviceType}</AppText>
            <AppText>{address(j)}</AppText>
            <AppText variant="caption">{new Date(j.createdAt).toLocaleString()}</AppText>
          </Card>
        ))}
      </List>
    </Screen>
  );
}
