import { useSession } from '@/services/session';
import { report } from '@/services/client';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { MAKES, YEARS } from '@/constants/vehicles';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { useOnboardingStore, type Fuel, type Transmission, type VehicleType } from '@/store/onboardingStore';
import { useStyles, type Palette } from '@/theme';

const TYPES = [
  { value: 'car', label: 'Car', icon: 'car-outline' },
  { value: 'bike', label: 'Bike', icon: 'bicycle-outline' },
] as const;

const FUELS = [
  { value: 'Petrol', icon: 'water-outline' },
  { value: 'Diesel', icon: 'water-outline' },
  { value: 'Hybrid', icon: 'flash-outline' },
  { value: 'Electric', icon: 'flash-outline' },
] as const;

const GEARS = [
  { value: 'Manual', label: 'Manual', icon: 'settings-outline' },
  { value: 'Automatic', label: 'Automatic', icon: 'cog-outline' },
] as const;

/** Screen 8 - Add vehicle. */
export default function VehicleScreen() {
  useEffect(() => {useSession.setState({addVehicle:false});}, []);
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { add } = useLocalSearchParams<{ add?: string }>();
  const addVehicle = useVehiclesStore((s) => s.add);
  const setVehicle = useOnboardingStore((s) => s.setVehicle);

  const [type, setType] = useState<VehicleType>('car');
  const [fuel, setFuel] = useState<Fuel>('Petrol');
  const [transmission, setTransmission] = useState<Transmission>('Automatic');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [plate, setPlate] = useState('');

  const makes = MAKES[type] as Record<string, readonly string[]>;
  const models = makes[make] ?? [];
  const complete = make && model && year && plate.trim().length >= 3;

  const changeType = (next: VehicleType) => {
    setType(next);
    setMake('');
    setModel('');
  };

  const [busy, setBusy] = useState(false);
  const save = async () => {
    const vehicle = { type, fuel, transmission, make, model, year, plate: plate.trim().toUpperCase() };
    setBusy(true);
    try {
      await addVehicle(vehicle);
    } catch (e) {
      report(e);
      return;
    } finally {
      setBusy(false);
    }
    // From Account the user just returns to the list; during onboarding the flow continues.
    if (add) {
      router.back();
      return;
    }
    setVehicle(vehicle);
    router.push('/done');
  };

  return (
    <Screen
      headerTitle="Add vehicle"
      headerSubtitle={add ? undefined : 'Step 3 of 3'}
      footer={
        <>
          <Button title="Save vehicle" loading={busy} disabled={!complete} onPress={save} />
          {!add && (
            <Button
              title="Skip for now"
              variant="text"
              onPress={() => {
                setVehicle(null);
                router.push('/done');
              }}
            />
          )}
        </>
      }
    >
      <AppText variant="title" style={styles.title}>
        Tell us about your vehicle
      </AppText>
      <AppText variant="subtitle">Mechanics and AI use this to bring the right tools.</AppText>

      <View style={styles.form}>
        <View style={styles.group}>
          <AppText variant="label">Vehicle type</AppText>
          <Segmented options={TYPES} value={type} onChange={changeType} />
        </View>

        <View style={styles.group}>
          <AppText variant="label">Fuel type</AppText>
          <View style={styles.wrap}>
            {FUELS.map((f) => (
              <Chip
                key={f.value}
                label={f.value}
                icon={f.icon}
                selected={fuel === f.value}
                onPress={() => setFuel(f.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="label">Transmission</AppText>
          <Segmented options={GEARS} value={transmission} onChange={setTransmission} />
        </View>

        <View style={styles.row}>
          <SelectField
            label="Make"
            value={make}
            options={Object.keys(makes)}
            onChange={(m) => {
              setMake(m);
              setModel('');
            }}
          />
          <SelectField label="Model" value={model} options={models} onChange={setModel} disabled={!make} />
        </View>

        <View style={styles.row}>
          <SelectField label="Year" value={year} options={YEARS} onChange={setYear} />
          <View style={styles.flex}>
            <TextField
              label="Number plate"
              placeholder="LEA-1234"
              autoCapitalize="characters"
              value={plate}
              onChangeText={setPlate}
            />
          </View>
        </View>
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    title: { marginTop: 8, marginBottom: 8 },
    form: { marginTop: 20, gap: 18 },
    group: { gap: 8 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    row: { flexDirection: 'row', gap: 12 },
  });
