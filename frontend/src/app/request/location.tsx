import { useCallback } from 'react';
import { locate } from '@/services/location';
import { useAction } from '@/hooks/useResource';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { LocationMap } from '@/components/LocationMap';

import { Screen } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import type { Point } from '@/services/types';
import { useRequestStore, type VehicleSpot } from '@/store/requestStore';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { useT } from '@/i18n';

const SPOTS: VehicleSpot[] = ['Road shoulder', 'Parking', 'On the road'];

/** Screen 13 - Request step 3: confirm pickup location. */
export default function LocationScreen() {
  const t = useT();
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { busy, run } = useAction();
  const { point, landmark, spot, patch } = useRequestStore();
  const handleSelectPoint = useCallback((next: Point) => patch({ point: next }), [patch]);

  return (
    <Screen headerTitle="Request help" headerSubtitle="Step 3 of 4 · Location">
      <View style={styles.progress}>
        <StepProgress step={3} />
      </View>

      <View style={styles.mapWrap}>
        <LocationMap point={point} onSelect={handleSelectPoint} />
        <AppText variant="caption" style={styles.mapHint}>
          Tap on the map to drop a pin or use GPS
        </AppText>
      </View>

      <View style={styles.locateBtn}>
        <Button
          title="Use current location"
          loading={busy}
          onPress={() => run(async () => patch({ point: await locate() }))}
        />
      </View>

      <BottomSheet>
        <View style={styles.addressRow}>
          <View style={styles.pin}>
            <Ionicons name="location" size={18} color={colors.primaryText} />
          </View>
          <View style={styles.flex}>
            <AppText style={styles.overline}>PICKUP LOCATION</AppText>
            <AppText variant="heading" style={styles.address}>
              {point ? [point.latitude, point.longitude].join(', ') : 'Enter an address or use GPS'}
            </AppText>
            <AppText variant="caption">Check your pickup before continuing</AppText>
          </View>
          {!!point && (
            <AppText variant="link" onPress={() => patch({ point: undefined })}>
              Clear GPS
            </AppText>
          )}
        </View>

        <AppText variant="label">Address or directions</AppText>
        <View style={styles.input}>
          <Ionicons name="flag-outline" size={20} color={colors.textMuted} />
          <TextInput
            maxLength={500}
            value={landmark}
            onChangeText={(t) => patch({ landmark: t })}
            placeholder={t('e.g. Opposite Shell petrol pump')}
            placeholderTextColor={colors.textPlaceholder}
            style={styles.inputText}
          />
        </View>

        <AppText variant="label">Where is the vehicle?</AppText>
        <View style={styles.chips}>
          {SPOTS.map((s) => (
            <Chip key={s} label={s} selected={spot === s} onPress={() => patch({ spot: s })} />
          ))}
        </View>

        <Button
          title="Confirm location"
          disabled={!point && !landmark.trim()}
          onPress={() => router.push('/request/review')}
        />
      </BottomSheet>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    progress: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    mapWrap: { flex: 1, minHeight: 240, gap: spacing.xs, marginBottom: spacing.md },
    mapHint: { textAlign: 'center', color: colors.textMuted },
    locateBtn: { marginBottom: spacing.md },
    addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    pin: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    overline: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.4, color: colors.textMuted },
    address: { fontSize: 16, lineHeight: 21 },
    input: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      height: 52,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    inputText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.text, padding: 0 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
