import { useRouter } from 'expo-router';
import { Card, List } from '@/components/Live';
import { logout, useSession } from '@/services/session';
import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';

import { MenuCard, MenuRow } from '@/components/MenuRow';
export default function MyProfile() {
  const user = useSession((s) => s.user);
  const router = useRouter();
  return (
    <Screen edges={['top']}>
      <AppText variant="title">My profile</AppText>
      <List>
        <Card>
          <Avatar name={user?.fullName || ''} size={52} />
          <AppText variant="heading">{user?.fullName}</AppText>
          <AppText>
            {user?.workshopName} · {user?.city}
          </AppText>
          <Badge label="Verified mechanic" />
          {user?.servicesOffered.map((s) => (
            <AppText key={s.id}>{s.title}</AppText>
          ))}
        </Card>
        <MenuCard>
          <MenuRow title="Bank details" icon="card-outline" onPress={() => router.push('/mechanic/bank')} />
          <MenuRow title="My details" icon="person-outline" onPress={() => router.push('/me/edit-profile')} />
          <MenuRow
            title="Expertise"
            icon="construct-outline"
            border
            onPress={() => router.push('/mechanic/expertise?edit=1')}
          />
          <MenuRow
            title="My documents"
            icon="document-text-outline"
            border
            onPress={() => router.push('/mechanic/documents')}
          />
          <MenuRow
            title="Notifications"
            icon="notifications-outline"
            border
            onPress={() => router.push('/me/notifications')}
          />
          <MenuRow
            title="Settings"
            icon="settings-outline"
            border
            onPress={() => router.push('/me/settings')}
          />
          <MenuRow
            title="Help & support"
            icon="help-buoy-outline"
            border
            onPress={() => router.push('/me/support')}
          />
          <MenuRow title="Log out" icon="log-out-outline" danger border onPress={logout} />
        </MenuCard>
      </List>
    </Screen>
  );
}
