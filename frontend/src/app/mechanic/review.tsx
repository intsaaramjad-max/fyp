import { useRouter, Redirect } from 'expo-router';
import { List } from '@/components/Live';
import { useAction } from '@/hooks/useResource';
import { api } from '@/services/client';
import { logout, applyUser, useSession } from '@/services/session';
import { type User } from '@/services/types';
import { showAlert } from '@/utils/alert';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';

export default function Review() {
  const user = useSession((s) => s.user);
  const router = useRouter();
  const { busy, run } = useAction();
  if (user?.verificationStatus === 'APPROVED') return <Redirect href="/jobs" />;
  return (
    <Screen centered>
      <Badge label={user?.verificationStatus || 'Pending'} />
      <AppText variant="title">Application status</AppText>
      <List>
        <AppText>Face check · {user?.biometricMatchStatus || 'Not submitted'}</AppText>
        <Button
          title="Check approval"
          loading={busy}
          onPress={() =>
            run(async () => {
              const { user } = await api<{ user: User }>('/auth/me');
              applyUser(user);
              if (user.verificationStatus !== 'APPROVED') showAlert('Application status', user.verificationStatus);
            })
          }
        />
        <Button title="Bank details" variant="text" onPress={() => router.push('/mechanic/bank')} />
        <Button title="Face verification" variant="text" onPress={() => router.push('/mechanic/selfie')} />
        <Button title="Edit application" variant="text" onPress={() => router.push('/mechanic/about')} />
        <Button title="Log out" variant="text" onPress={logout} />
      </List>
    </Screen>
  );
}
