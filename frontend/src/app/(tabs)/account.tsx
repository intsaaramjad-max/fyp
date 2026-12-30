import { logout } from '@/services/session';
import { useResource } from '@/hooks/useResource';
import { StyleSheet, View } from 'react-native';

import { useRouter } from 'expo-router';

import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { MenuCard, MenuRow } from '@/components/MenuRow';
import { Screen } from '@/components/Screen';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { fonts, radius, spacing, useStyles, type Palette } from '@/theme';

/** Screen 65 - Account: profile and links to vehicles, payments, safety, settings. */
export default function AccountScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { profile, phone } = useOnboardingStore();
  const vehicleCount = useVehiclesStore((s) => s.vehicles.length);
  const contactCount = useResource<{ contacts: unknown[] }>('/profile/contacts').data?.contacts?.length;
  const unread = useResource<{ unreadCount: number }>('/notifications').data?.unreadCount || 0;

  const name = profile.fullName.trim() || 'Driver';
  const masked = phone.length >= 7 ? `+92 ${phone.slice(0, 3)} ••• ${phone.slice(-4)}` : '';

  const help = () => router.push('/me/support');
  return (
    <Screen edges={['top']}>
      <AppText variant="title" style={styles.title}>
        Account
      </AppText>

      <View style={styles.profile}>
        <Avatar name={name} size={56} />
        <View style={styles.flex}>
          <AppText variant="heading">{name}</AppText>
          <AppText variant="caption">{masked}</AppText>
        </View>
        <AppText variant="link" onPress={() => router.push('/me/edit-profile')}>
          Edit
        </AppText>
      </View>

      <MenuCard>
        <MenuRow
          icon="car-outline"
          title="My vehicles"
          subtitle={String(vehicleCount)}
          onPress={() => router.push('/me/vehicles')}
        />
        <MenuRow
          icon="wallet-outline"
          title="Payments"
          subtitle="Cash history"
          border
          onPress={() => router.push('/me/payments')}
        />
        <MenuRow
          icon="shield-checkmark-outline"
          title="Safety & emergency contacts"
          subtitle={contactCount == null ? undefined : String(contactCount) + ' contacts'}
          border
          onPress={() => router.push('/me/safety')}
        />
        <MenuRow
          icon="notifications-outline"
          title="Notifications"
          border
          onPress={() => router.push('/me/notifications')}
          right={
            unread > 0 ? (
              <View style={styles.badge}>
                <AppText style={styles.badgeText}>{unread}</AppText>
              </View>
            ) : undefined
          }
        />
        <MenuRow
          icon="settings-outline"
          title="Settings"
          subtitle="Language, appearance"
          border
          onPress={() => router.push('/me/settings')}
        />
        <MenuRow icon="help-buoy-outline" title="Help & support" border onPress={help} />
      </MenuCard>

      <MenuCard>
        <MenuRow icon="log-out-outline" title="Log out" danger onPress={logout} />
      </MenuCard>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, gap: 2 },
    title: { marginBottom: spacing.lg },
    profile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    badge: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: fonts.bold, fontSize: 12, color: colors.onPrimary },
  });
