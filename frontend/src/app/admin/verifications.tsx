import { useRouter } from 'expo-router';
import { Card, List, Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import { type User } from '@/services/types';
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';

export default function Verifications() {
  const router = useRouter();
  const q = useResource<{ users: User[] }>('/admin/users?role=MECHANIC&status=PENDING');
  return (
    <Screen headerTitle="Verifications pending">
      <List>
        <Status query={q} empty={!q.data?.users.length} />
        {q.data?.users.map((u) => (
          <Card key={u.id} onPress={() => router.push({ pathname: '/admin/user', params: { id: u.id } })}>
            <Avatar name={u.fullName} />
            <AppText variant="heading">{u.fullName}</AppText>
            <AppText>{u.documents?.cnicFront ? 'Documents submitted' : 'Waiting for documents'}</AppText>
            <AppText variant="caption">
              {u.city} · {u.email}
            </AppText>
          </Card>
        ))}
      </List>
    </Screen>
  );
}
