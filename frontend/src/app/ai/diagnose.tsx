import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { showAlert } from '@/utils/alert';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { InfoBanner } from '@/components/InfoBanner';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Waveform } from '@/components/Waveform';
import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import {
  RecordingPresets,
  useAudioRecorder,
  useAudioRecorderState,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { useAction } from '@/hooks/useResource';

import { useAiStore, type DiagnoseMode } from '@/store/aiStore';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { clock, vehicleTitle } from '@/utils/format';
import { useT } from '@/i18n';

const TABS = [
  { value: 'photo', label: 'Photo', icon: 'camera-outline' },
  { value: 'sound', label: 'Sound', icon: 'mic-outline' },
  { value: 'describe', label: 'Describe', icon: 'create-outline' },
] as const;

const SYMPTOMS = ['Clicking sound', 'Warning light', 'Overheating', 'Strange smell', 'Vibration'];

/** Screens 19 + 20 - AI diagnosis step 1: capture a photo, an engine sound, or a description. */
export default function DiagnoseScreen() {
  const t = useT();
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const vehicle = useActiveVehicle();
  const mode = useAiStore((s) => s.mode);
  const setMode = useAiStore((s) => s.setMode);

  const [photo, setPhoto] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [audio, setAudio] = useState('');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const { busy, run } = useAction();
  const takePhoto = async (source: 'camera' | 'library') => {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted)
        return showAlert('Camera permission needed', 'Allow camera access in Settings to take a photo.');
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPhoto(result.assets[0].uri);
  };

  const toggleRecording = () =>
    run(async () => {
      if (state.isRecording) {
        await recorder.stop();
        setAudio(recorder.uri || '');
        await setAudioModeAsync({ allowsRecording: false });
      } else {
        if (!(await requestRecordingPermissionsAsync()).granted)
          throw new Error('Microphone permission is required.');
        setAudio('');
        await setAudioModeAsync({ allowsRecording: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      }
    });
  const input = mode === 'sound' ? audio : mode === 'photo' ? photo : description.trim();
  const analyse = () =>
    run(async () => {
      if (!input) return;
      const item = await useAiStore.getState().diagnose(mode, input, vehicleTitle(vehicle));
      router.push({ pathname: '/ai/result', params: { id: item.id } });
    });
  const footer = (
    <Button
      title={state.isRecording ? 'Stop recording' : 'Analyse'}
      loading={busy}
      disabled={!input && !state.isRecording}
      onPress={state.isRecording ? toggleRecording : analyse}
    />
  );
  return (
    <Screen headerTitle="AI diagnosis" headerSubtitle="Capture" onClose={() => router.back()} footer={footer}>
      <Segmented
        options={TABS}
        value={mode}
        onChange={(m: DiagnoseMode) => {
          if (!state.isRecording) setMode(m);
        }}
      />

      {mode === 'photo' && (
        <>
          <View style={styles.viewfinder}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.preview} resizeMode="cover" />
            ) : (
              <>
                <View style={styles.frame}>
                  <Ionicons name="speedometer-outline" size={36} color={colors.primary} />
                </View>
                <AppText style={styles.pointHint}>Point at the warning light or engine bay</AppText>
              </>
            )}
          </View>

          <View style={styles.controls}>
            <Pressable
              accessibilityLabel="Choose from gallery"
              style={styles.sideButton}
              onPress={() => takePhoto('library')}
            >
              <Ionicons name="image-outline" size={22} color={colors.text} />
            </Pressable>
            <Pressable
              accessibilityLabel="Take photo"
              style={styles.shutterHalo}
              onPress={() => takePhoto('camera')}
            >
              <View style={styles.shutter}>
                <Ionicons name="camera-outline" size={26} color={colors.text} />
              </View>
            </Pressable>
            <Pressable accessibilityLabel="Retake" style={styles.sideButton} onPress={() => setPhoto(null)}>
              <Ionicons name="refresh-outline" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.tips}>
            <Ionicons name="information-circle-outline" size={20} color={colors.info} />
            <View style={styles.flex}>
              <AppText variant="label" style={{ color: colors.info }}>
                Tips for a good photo
              </AppText>
              <AppText variant="caption" style={{ color: colors.text }}>
                Use flash at night · keep the problem area in focus · include some surroundings.
              </AppText>
            </View>
          </View>
        </>
      )}

      {mode === 'sound' && (
        <>
          <View style={styles.soundCard}>
            <Pressable
              accessibilityLabel={state.isRecording ? 'Stop recording' : 'Start recording'}
              onPress={toggleRecording}
              style={styles.micHalo}
            >
              <View style={styles.micButton}>
                <Ionicons name={state.isRecording ? 'stop' : 'mic'} size={26} color={colors.text} />
              </View>
            </Pressable>
            <AppText variant="heading" style={styles.listening}>
              {state.isRecording
                ? `Listening… ${clock(Math.floor(state.durationMillis / 1000))}`
                : audio
                  ? `Recorded ${clock(Math.floor(state.durationMillis / 1000))}`
                  : 'Tap the mic to start'}
            </AppText>
            <Waveform active={state.isRecording} />
          </View>
          <InfoBanner text="Record a short sample of engine sound. The service checks sound patterns only." />
        </>
      )}

      {mode === 'describe' && (
        <>
          <AppText variant="heading" style={styles.describeTitle}>
            What’s happening?
          </AppText>
          <TextInput
            multiline
            value={description}
            onChangeText={setDescription}
            placeholder={t('e.g. The car makes a clicking sound and won’t start.')}
            placeholderTextColor={colors.textPlaceholder}
            textAlignVertical="top"
            style={styles.textarea}
          />
          <View style={styles.symptoms}>
            {SYMPTOMS.map((s) => (
              <Chip
                key={s}
                label={s}
                selected={false}
                onPress={() => setDescription((d) => (d ? `${d}. ${s}` : s))}
              />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    viewfinder: {
      height: 340,
      marginTop: spacing.lg,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: '#1A1A1A',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.lg,
    },
    preview: { width: '100%', height: '100%' },
    frame: {
      width: 220,
      height: 160,
      borderRadius: radius.md,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pointHint: { color: '#FFFFFF', fontFamily: fonts.regular, fontSize: 13 },
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      marginVertical: spacing.lg,
    },
    sideButton: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: colors.segmentTrack,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shutterHalo: {
      width: 76,
      height: 76,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(244,165,35,0.25)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    shutter: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tips: {
      flexDirection: 'row',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.infoBorder,
      backgroundColor: colors.infoTint,
    },
    soundCard: {
      alignItems: 'center',
      gap: spacing.lg,
      marginVertical: spacing.lg,
      padding: spacing.xl,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    micHalo: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    micButton: {
      width: 60,
      height: 60,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listening: { fontSize: 18 },
    describeTitle: { marginTop: spacing.xl, marginBottom: spacing.md },
    textarea: {
      minHeight: 140,
      padding: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      fontFamily: fonts.regular,
      fontSize: 16,
      lineHeight: 22,
      color: colors.text,
    },
    symptoms: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  });
