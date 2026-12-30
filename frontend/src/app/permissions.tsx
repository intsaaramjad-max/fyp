import * as Location from 'expo-location';
import { requestCameraPermissionsAsync } from 'expo-image-picker';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { report } from '@/services/client';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';

import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';

const PERMISSIONS = [
  { key: 'location', icon: 'location-outline', title: 'Location', text: 'Set a pickup pin' },
  { key: 'microphone', icon: 'mic-outline', title: 'Microphone', text: 'Engine sound diagnosis' },
  { key: 'camera', icon: 'camera-outline', title: 'Camera', text: 'Photo-based AI diagnosis' },
] as const;

/** Screen 6 - Ask for permissions. */
export default function PermissionsScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();

  const [enabled, setEnabled] = useState<Record<string, boolean>>({
    location: true,
    microphone: true,
    camera: true,
  });

  const next = () => router.push('/profile');
  const allow = async () => {
    try {
      if (enabled.location) await Location.requestForegroundPermissionsAsync();
      if (enabled.camera) await requestCameraPermissionsAsync();
      if (enabled.microphone) await requestRecordingPermissionsAsync();
      next();
    } catch (error) {
      report(error);
    }
  };

  return (
    <Screen
      footer={
        <>
          <Button title="Allow & continue" onPress={allow} />
          <Button title="Not now" variant="text" onPress={next} />
        </>
      }
    >
      <AppText variant="title" style={styles.title}>
        Allow access for faster help
      </AppText>
      <AppText variant="subtitle">We only use these when you request help or use voice features.</AppText>

      <View style={styles.card}>
        {PERMISSIONS.map((p) => (
          <View key={p.key} style={styles.row}>
            <View style={styles.iconBox}>
              <Ionicons name={p.icon} size={20} color={colors.text} />
            </View>
            <View style={styles.texts}>
              <AppText variant="body">{p.title}</AppText>
              <AppText variant="caption">{p.text}</AppText>
            </View>
            <Switch
              value={enabled[p.key]}
              onValueChange={(v) => setEnabled((e) => ({ ...e, [p.key]: v }))}
              trackColor={{ true: colors.primary, false: colors.disabled }}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    title: { marginTop: 24, marginBottom: 8 },
    card: {
      marginTop: 24,
      padding: spacing.lg,
      gap: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    texts: { flex: 1 },
  });
