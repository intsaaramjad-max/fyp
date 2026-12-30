import { Stack } from 'expo-router';

import { useColors } from '@/theme';

/** Admin screens that sit on top of the tabs: sign-in, request / user / verification details, settings pages. */
export default function AdminLayout() {
  const colors = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
  );
}
