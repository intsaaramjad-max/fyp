import { useRouter } from 'expo-router';
import { Card, List } from '@/components/Live';
import { logout, useSession } from '@/services/session';
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';

import { MenuCard, MenuRow } from '@/components/MenuRow';
export default function Settings() {
  const router = useRouter();
  const me = useSession((s) => s.user);
  return (
    <Screen edges={['top']}>
      <AppText variant="title">Settings</AppText>
      <List>
        <Card>
          <Avatar name={me?.fullName || ''} />
          <AppText variant="heading">{me?.fullName}</AppText>
          <AppText>{me?.email}</AppText>
        </Card>
        <MenuCard>
          <MenuRow
            title="Verifications"
            icon="id-card-outline"
            onPress={() => router.push('/admin/verifications')}
          />
          <MenuRow
            title="Support tickets"
            icon="help-circle-outline"
            border
            onPress={() => router.push('/admin/support')}
          />
          <MenuRow
            title="Language & appearance"
            icon="contrast-outline"
            border
            onPress={() => router.push('/me/settings')}
          />
          <MenuRow title="Log out" danger border icon="log-out-outline" onPress={logout} />
        </MenuCard>
      </List>
    </Screen>
  );
}
