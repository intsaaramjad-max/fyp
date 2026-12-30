import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { OptionCard } from '@/components/OptionCard';
import { Screen } from '@/components/Screen';
import { useOnboardingStore } from '@/store/onboardingStore';
import { radius, useColors, useStyles, type Palette } from '@/theme';

/** Screen 3 - Choose role (driver or mechanic). */
export default function RoleScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const role = useOnboardingStore((s) => s.role);
  const setRole = useOnboardingStore((s) => s.setRole);

  return (
    <Screen
      footer={
        <>
          <Button title="Continue" arrow onPress={() => router.push('/phone')} />
          <View style={styles.login}>
            <AppText variant="subtitle" style={{ color: colors.text }}>
              Already have an account?{' '}
            </AppText>
            <AppText variant="link" onPress={() => router.push('/login')}>
              Log in
            </AppText>
          </View>
          <AppText variant="caption" style={styles.staff} onPress={() => router.push('/login?staff=1')}>
            Staff? Sign in to the admin console
          </AppText>
        </>
      }
    >
      <View style={styles.halo}>
        <View style={styles.badge}>
          <Ionicons name="help-buoy-outline" size={34} color={colors.text} />
        </View>
      </View>

      <AppText variant="title">How will you use{'\n'}RoadRescue?</AppText>
      <AppText variant="subtitle" style={styles.sub}>
        Pick a role to personalise your experience.
      </AppText>

      <View style={styles.list}>
        <OptionCard
          icon="car-outline"
          title="I need roadside help"
          subtitle="Request mechanics, AI diagnosis & towing"
          selected={role === 'driver'}
          onPress={() => setRole('driver')}
        />
        <OptionCard
          icon="construct-outline"
          title="I’m a mechanic"
          subtitle="Get nearby jobs and earn on your schedule"
          selected={role === 'mechanic'}
          onPress={() => setRole('mechanic')}
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    halo: {
      width: 96,
      height: 96,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 16,
      marginBottom: 20,
    },
    badge: {
      width: 64,
      height: 64,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sub: { marginTop: 8, marginBottom: 24 },
    list: { gap: 12 },
    staff: { textAlign: 'center', paddingTop: 4, textDecorationLine: 'underline' },
    login: { flexDirection: 'row', justifyContent: 'center', paddingTop: 4 },
  });
