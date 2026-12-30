import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { RegistrationScreen } from '@/components/RegistrationScreen';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { CITIES } from '@/constants/vehicles';
import { useMechanicStore } from '@/store/mechanicStore';
import { formatCnic } from '@/utils/format';
import { useStyles, type Palette } from '@/theme';

const RADII = [5, 10, 15, 25] as const;

/** Screen 25 - Registration step 1: who you are and how far you will travel. */
export default function AboutScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { name, cnic, city, radiusKm, workshop, patch } = useMechanicStore();
  const complete = name.trim().length >= 3 && cnic.length === 13;

  return (
    <RegistrationScreen
      step={1}
      stepName="About you"
      footer={
        <Button
          title="Continue"
          arrow
          disabled={!complete}
          onPress={() => router.push('/mechanic/expertise')}
        />
      }
    >
      <View style={styles.form}>
        <TextField
          label="Full name"
          icon="person-outline"
          placeholder="Marcus Johnson"
          value={name}
          onChangeText={(t) => patch({ name: t })}
          autoCapitalize="words"
        />
        <TextField
          label="CNIC number"
          icon="card-outline"
          placeholder="35202-1234567-1"
          value={formatCnic(cnic)}
          onChangeText={(t) => patch({ cnic: t.replace(/\D/g, '').slice(0, 13) })}
          keyboardType="number-pad"
          hint="13 digits. Checked against the NADRA format."
        />
        <SelectField
          label="City"
          icon="location-outline"
          value={city}
          options={CITIES}
          onChange={(v) => patch({ city: v })}
        />

        <View style={styles.group}>
          <AppText variant="label">Service radius</AppText>
          <View style={styles.chips}>
            {RADII.map((r) => (
              <Chip
                key={r}
                label={`${r} km`}
                selected={radiusKm === r}
                onPress={() => patch({ radiusKm: r })}
              />
            ))}
          </View>
        </View>

        <TextField
          label="Workshop name (optional)"
          icon="storefront-outline"
          placeholder="e.g. Marcus Auto Works"
          value={workshop}
          onChangeText={(t) => patch({ workshop: t })}
        />
      </View>
    </RegistrationScreen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    form: { gap: 18 },
    group: { gap: 8 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  });
