import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import { fonts, radius, useColors, useStyles, type Palette } from '@/theme';
import { vehicleTitle } from '@/utils/format';
import { AppText } from './AppText';

/** Small pill showing which vehicle the AI is talking about. */
export function VehicleChip() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const v = useActiveVehicle();
  return (
    <View style={styles.chip}>
      <Ionicons name="car" size={14} color={colors.primary} />
      <AppText style={styles.text}>
        {[vehicleTitle(v), v.fuel, v.transmission].filter(Boolean).join(' · ')}
      </AppText>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    text: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  });
