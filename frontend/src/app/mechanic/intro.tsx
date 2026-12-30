import { logout } from '@/services/session';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';

const PERKS: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }[] = [
  { icon: 'wallet-outline', title: 'Cash payments', text: 'Track completed service charges' },
  { icon: 'sparkles-outline', title: 'Job details', text: 'Know the problem before you arrive' },
  {
    icon: 'shield-checkmark-outline',
    title: 'Account verification',
    text: 'Submit your documents for review',
  },
];

/** Screen 24 - Pitch for mechanics, then start registration. */
export default function MechanicIntroScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();

  return (
    <Screen
      headerTitle=" "
      onBack={logout}
      footer={
        <>
          <AppText variant="caption" style={styles.note}>
            Takes about 10 minutes · have your CNIC ready
          </AppText>
          <Button title="Log out" variant="text" onPress={logout} />
          <Button title="Start registration" arrow onPress={() => router.push('/mechanic/about')} />
        </>
      }
    >
      <View style={styles.halo}>
        <View style={styles.badge}>
          <Ionicons name="construct" size={32} color={colors.text} />
        </View>
      </View>

      <AppText variant="title">Earn by helping drivers near you</AppText>
      <AppText variant="subtitle" style={styles.sub}>
        Get roadside jobs that match your skills and go online whenever you want.
      </AppText>

      <View style={styles.list}>
        {PERKS.map((p) => (
          <View key={p.title} style={styles.card}>
            <View style={styles.icon}>
              <Ionicons name={p.icon} size={22} color={colors.primaryText} />
            </View>
            <View style={styles.texts}>
              <AppText variant="heading">{p.title}</AppText>
              <AppText variant="caption">{p.text}</AppText>
            </View>
          </View>
        ))}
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
      marginTop: 8,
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
    list: { gap: spacing.md },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    icon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1, gap: 2 },
    note: { textAlign: 'center' },
  });
