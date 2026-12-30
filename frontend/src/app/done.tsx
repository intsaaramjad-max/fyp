import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useOnboardingStore } from '@/store/onboardingStore';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';

/** Screen 9 - "You're all set" summary. */
export default function DoneScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { profile, vehicle, language } = useOnboardingStore();

  const firstName = profile.fullName.split(' ')[0];

  // Only show a row for things the user actually completed.
  const rows: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [];
  if (vehicle)
    rows.push({ icon: 'car-outline', text: `${vehicle.make} ${vehicle.model} ${vehicle.year} added` });
  if (profile.emergencyContact.trim())
    rows.push({ icon: 'shield-checkmark-outline', text: 'Emergency contact saved' });
  rows.push({ icon: 'globe-outline', text: `Language: ${language === 'en' ? 'English' : 'اردو'}` });

  return (
    <Screen centered footer={<Button title="Go to home" arrow onPress={() => router.replace('/home')} />}>
      <View style={styles.center}>
        <View style={styles.halo}>
          <View style={styles.check}>
            <Ionicons name="checkmark" size={40} color={colors.success} />
          </View>
        </View>

        <AppText variant="title" style={styles.title}>
          You’re all set{firstName ? `, ${firstName}` : ''}!
        </AppText>
        <AppText variant="subtitle" style={styles.sub}>
          Use SOS to request a roadside mechanic.
        </AppText>

        <View style={styles.card}>
          {rows.map((r) => (
            <View key={r.text} style={styles.row}>
              <View style={styles.rowIcon}>
                <Ionicons name={r.icon} size={16} color={colors.success} />
              </View>
              <AppText variant="subtitle" style={{ color: colors.text }}>
                {r.text}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    center: { alignItems: 'center' },
    halo: {
      width: 112,
      height: 112,
      borderRadius: radius.pill,
      backgroundColor: colors.successTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    check: {
      width: 72,
      height: 72,
      borderRadius: radius.pill,
      backgroundColor: '#1E8A4C22',
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { marginTop: 28, textAlign: 'center' },
    sub: { marginTop: 8, marginBottom: 24, textAlign: 'center' },
    card: {
      alignSelf: 'stretch',
      gap: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    rowIcon: {
      width: 28,
      height: 28,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.successTint,
    },
  });
