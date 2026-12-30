import { api } from '@/services/client';
import { applyUser } from '@/services/session';
import { useAction } from '@/hooks/useResource';
import type { User } from '@/services/types';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { RegistrationScreen } from '@/components/RegistrationScreen';
import { ISSUES } from '@/constants/issues';
import { useMechanicStore } from '@/store/mechanicStore';
import type { Fuel, Transmission, VehicleType } from '@/store/onboardingStore';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';

const TYPES: { value: VehicleType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'car', label: 'Car', icon: 'car-outline' },
  { value: 'bike', label: 'Bike', icon: 'bicycle-outline' },
];
const FUELS: Fuel[] = ['Petrol', 'Diesel', 'Hybrid', 'Electric'];
const GEARS: Transmission[] = ['Manual', 'Automatic'];

/** Adds the value if missing, removes it if present. */
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Screen 26 - Registration step 2: what you can repair. Also used from Profile -> Edit (?edit=1). */
export default function ExpertiseScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const { types, fuels, gears, services, tow, patch } = useMechanicStore();
  const complete = types.length > 0 && fuels.length > 0 && gears.length > 0 && (services.length > 0 || tow);

  const { busy, run } = useAction();
  const next = () =>
    run(async () => {
      const { name, city, cnic, workshop, radiusKm } = useMechanicStore.getState();
      const servicesOffered = ISSUES.filter((i) => services.includes(i.id) || (tow && i.id === 'towing')).map(
        ({ id, title }) => ({ id, title, enabled: true }),
      );
      const { user } = await api<{ user: User }>('/profile', 'PATCH', {
        fullName: name.trim(),
        city,
        cnicNumber: cnic,
        workshopName: workshop,
        servicesOffered,
        specialization: JSON.stringify({ types, fuels, gears, tow, radiusKm }),
      });
      applyUser(user);
      if (edit) router.back();
      else router.push('/mechanic/documents');
    });

  return (
    <RegistrationScreen
      step={2}
      stepName="Expertise"
      footer={
        <Button
          title={edit ? 'Save' : 'Continue'}
          arrow={!edit}
          loading={busy}
          disabled={!complete}
          onPress={next}
        />
      }
    >
      <AppText variant="title">What can you repair?</AppText>
      <AppText variant="subtitle" style={styles.sub}>
        We only send jobs that match your skills.
      </AppText>

      <View style={styles.form}>
        <View style={styles.group}>
          <AppText variant="label">Vehicle type</AppText>
          <View style={styles.chips}>
            {TYPES.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                icon={t.icon}
                selected={types.includes(t.value)}
                onPress={() => patch({ types: toggle(types, t.value) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="label">Fuel type</AppText>
          <View style={styles.chips}>
            {FUELS.map((f) => (
              <Chip
                key={f}
                label={f}
                selected={fuels.includes(f)}
                onPress={() => patch({ fuels: toggle(fuels, f) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="label">Transmission</AppText>
          <View style={styles.chips}>
            {GEARS.map((g) => (
              <Chip
                key={g}
                label={g}
                selected={gears.includes(g)}
                onPress={() => patch({ gears: toggle(gears, g) })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="label">Services you offer</AppText>
          {ISSUES.map((i) => {
            const on = services.includes(i.id);
            return (
              <Pressable
                key={i.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => patch({ services: toggle(services, i.id) })}
                style={[styles.row, on && styles.rowOn]}
              >
                <MaterialCommunityIcons name={i.icon} size={22} color={colors.text} />
                <AppText style={styles.rowText}>{i.title}</AppText>
                <View style={[styles.box, on && styles.boxOn]}>
                  {on && <Ionicons name="checkmark" size={16} color={colors.text} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.row, styles.towRow]}>
          <MaterialCommunityIcons name="tow-truck" size={24} color={colors.text} />
          <View style={styles.rowText}>
            <AppText variant="heading">I own a tow truck</AppText>
            <AppText variant="caption">Unlocks towing requests</AppText>
          </View>
          <Switch
            value={tow}
            onValueChange={(v) => patch({ tow: v })}
            trackColor={{ true: colors.primary }}
          />
        </View>
      </View>
    </RegistrationScreen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    sub: { marginTop: 8, marginBottom: 20 },
    form: { gap: 20 },
    group: { gap: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    rowOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
    towRow: { borderWidth: 1 },
    rowText: { flex: 1 },
    box: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  });
