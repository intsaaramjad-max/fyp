import { Stack } from 'expo-router';

import { useColors } from '@/theme';

/** Stack for mechanic registration: intro -> 5 steps -> review (and the standalone documents / edit screens). */
export default function MechanicLayout() {
  const colors = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="review" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
