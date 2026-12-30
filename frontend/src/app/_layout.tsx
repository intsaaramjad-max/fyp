import { restore, useSession } from '@/services/session';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import {
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_500Medium,
  NotoNaskhArabic_600SemiBold,
  NotoNaskhArabic_700Bold,
} from '@expo-google-fonts/noto-naskh-arabic';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform, Text, View } from 'react-native';

import { useIsRTL } from '@/i18n';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useColors, useScheme } from '@/theme';

// Keep the native splash visible until fonts and saved settings are ready.
if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

/** true once a persisted zustand store has been read from storage. */
function useHydrated(store: {
  persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
}) {
  return useSyncExternalStore(
    (onStoreChange) => store.persist.onFinishHydration(onStoreChange),
    () => store.persist.hasHydrated(),
    () => false,
  );
}

/**
 * Root layout: loads fonts and saved settings once, sets the theme / text direction for the whole app,
 * then renders whichever screen the URL points to.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    NotoNaskhArabic_400Regular,
    NotoNaskhArabic_500Medium,
    NotoNaskhArabic_600SemiBold,
    NotoNaskhArabic_700Bold,
  });
  const settingsReady = useHydrated(useSettingsStore);
  const languageReady = useHydrated(useOnboardingStore);
  const colors = useColors();
  const scheme = useScheme();
  const rtl = useIsRTL();

  const { user, ready: sessionReady } = useSession();
  useEffect(() => {
    void restore();
  }, []);
  const ready = sessionReady && (fontsLoaded || Boolean(fontError)) && settingsReady && languageReady;
  useEffect(() => {
    if (ready && Platform.OS !== 'web') {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [ready]);

  if (!ready) return null;

  return (
    // `direction: 'rtl'` mirrors every row layout in the app when the language is Urdu.
    <View style={{ flex: 1, backgroundColor: colors.background, direction: rtl ? 'rtl' : 'ltr' }}>
      {__DEV__ && process.env.EXPO_PUBLIC_AUTH_EMULATOR === '1' && (
        <Text style={{ backgroundColor: '#FFEDB5', color: '#533600', padding: 7, textAlign: 'center' }}>
          Firebase demo · Use test details only. Check the terminal for your code.
        </Text>
      )}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View
        style={
          Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' } : { flex: 1 }
        }
      >
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="index" />
          <Stack.Protected guard={!user}>
            {['role', 'language', 'phone', 'otp', 'permissions', 'profile', 'login'].map((name) => (
              <Stack.Screen name={name} key={name} />
            ))}
          </Stack.Protected>
          <Stack.Protected guard={user?.role === 'DRIVER'}>
            {['(tabs)', 'vehicle', 'done', 'request', 'ai'].map((name) => (
              <Stack.Screen name={name} key={name} />
            ))}
          </Stack.Protected>
          <Stack.Protected guard={user?.role === 'MECHANIC'}>
            <Stack.Screen name="mechanic" />
            <Stack.Protected guard={user?.verificationStatus === 'APPROVED'}>
              <Stack.Screen name="(mechanic)" />
            </Stack.Protected>
          </Stack.Protected>
          <Stack.Protected guard={!!user}>
            <Stack.Screen name="me" />
            <Stack.Screen name="service" />
          </Stack.Protected>
          <Stack.Protected guard={user?.role === 'ADMIN'}>
            <Stack.Screen name="admin" />
            <Stack.Screen name="(admin)" />
          </Stack.Protected>
        </Stack>
      </View>
    </View>
  );
}
