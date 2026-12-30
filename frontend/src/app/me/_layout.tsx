import { Stack } from 'expo-router';

import { useColors } from '@/theme';

/** Pages opened from the Account tab: vehicles, payments, safety, settings, notifications, edit profile. */
export default function MeLayout() {
  const colors = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
  );
}
