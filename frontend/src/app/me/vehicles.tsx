import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { showAlert } from '@/utils/alert';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { InfoBanner } from '@/components/InfoBanner';
import { Screen } from '@/components/Screen';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { vehicleMeta, vehicleTitle } from '@/utils/format';

/** Screen 66 - My vehicles. Tap one to make it the default for new requests. */
export default function VehiclesScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { vehicles, activeId, select, remove } = useVehiclesStore();

  const confirmRemove = (id: string, title: string) =>
    showAlert('Remove vehicle?', title, [
      { text: 'Remove', style: 'destructive', onPress: () => remove(id) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <Screen
      headerTitle="My vehicles"
      footer={
        <Button
          title="Add a vehicle"
          icon="add-circle-outline"
          onPress={() => router.push({ pathname: '/vehicle', params: { add: '1' } })}
        />
      }
    >
      <AppText variant="subtitle" style={styles.sub}>
        Select the vehicle you need help with. It becomes your default for new requests.
      </AppText>

      <View style={styles.list}>
        {vehicles.map((v) => {
          const active = v.id === activeId;
          return (
            <Pressable
              key={v.id}
              onPress={() => select(v.id)}
              onLongPress={() => confirmRemove(v.id, vehicleTitle(v))}
              style={[styles.card, active && styles.cardActive]}
            >
              <View style={[styles.icon, active && styles.iconActive]}>
                <Ionicons
                  name={v.type === 'car' ? 'car-outline' : 'bicycle-outline'}
                  size={22}
                  color={colors.text}
                />
              </View>
              <View style={styles.flex}>
                <AppText variant="heading">{vehicleTitle(v)}</AppText>
                <AppText variant="caption">{vehicleMeta(v)}</AppText>
              </View>
              {active ? <Badge label="Default" tone="primary" dot={false} /> : <View style={styles.radio} />}
            </Pressable>
          );
        })}
        {vehicles.length === 0 && (
          <AppText variant="caption" style={styles.empty}>
            No vehicles yet.
          </AppText>
        )}
      </View>

      <AppText variant="caption" style={styles.hint}>
        Tip: press and hold a vehicle to remove it.
      </AppText>

      <InfoBanner text="Cars & bikes · Petrol, Diesel, Hybrid, Electric · Manual & Automatic. AI diagnosis supports cars and bikes." />
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, gap: 2 },
    sub: { marginBottom: spacing.lg },
    list: { gap: spacing.md },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    cardActive: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
    icon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconActive: { backgroundColor: colors.primary },
    radio: { width: 24, height: 24, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border },
    empty: { textAlign: 'center', paddingVertical: spacing.xl },
    hint: { textAlign: 'center', marginVertical: spacing.lg },
  });
