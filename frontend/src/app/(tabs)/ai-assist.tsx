import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { VehicleChip } from '@/components/VehicleChip';
import { useAiStore } from '@/store/aiStore';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { DirIcon } from '@/components/DirIcon';

/** Screen 17 - AI Assist tab: start a diagnosis, ask the AI, see recent diagnoses. */
export default function AiAssistScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const recent = useAiStore((s) => s.recent);

  return (
    <Screen edges={['top']}>
      <AppText variant="title" style={styles.title}>
        AI Assist
      </AppText>
      <AppText variant="subtitle">Check vehicle symptoms, photos and engine sounds.</AppText>

      <View style={styles.chip}>
        <VehicleChip />
      </View>

      {/* diagnose */}
      <View style={styles.dark}>
        <View style={styles.darkIcon}>
          <Ionicons name="camera-outline" size={22} color={colors.text} />
        </View>
        <AppText style={styles.darkTitle}>Diagnose a problem</AppText>
        <AppText style={styles.darkText}>Snap a photo of a warning light or record the engine sound.</AppText>
        <Pressable style={styles.start} onPress={() => router.push('/ai/diagnose')}>
          <AppText style={styles.startText}>Start diagnosis</AppText>
          <DirIcon name="arrow-forward" size={16} color={colors.text} />
        </Pressable>
      </View>

      {/* ask */}
      <Pressable style={styles.ask} onPress={() => router.push('/ai/chat')}>
        <View style={styles.askIcon}>
          <Ionicons name="sparkles" size={20} color={colors.text} />
        </View>
        <View style={styles.flex}>
          <AppText variant="heading">Ask RoadRescue AI</AppText>
          <AppText variant="caption">Describe what is happening to your vehicle.</AppText>
        </View>
        <View style={styles.mic}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
        </View>
      </Pressable>

      {/* recent */}
      <AppText variant="heading" style={styles.recentTitle}>
        Recent diagnoses
      </AppText>
      <View style={styles.list}>
        {recent.map((r, i) => (
          <Pressable
            key={r.id}
            style={[styles.item, i > 0 && styles.itemBorder]}
            onPress={() => router.push({ pathname: '/ai/result', params: { id: r.id } })}
          >
            <View style={styles.itemIcon}>
              <MaterialCommunityIcons name="car-battery" size={20} color={colors.text} />
            </View>
            <View style={styles.flex}>
              <AppText variant="body">{r.result.issue}</AppText>
              <AppText variant="caption">
                {r.when} · {r.vehicle}
              </AppText>
            </View>
            <DirIcon name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    title: { marginTop: spacing.sm, marginBottom: spacing.sm },
    chip: { marginTop: spacing.lg },
    dark: {
      gap: spacing.sm,
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: '#1A1A1A',
    },
    darkIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    darkTitle: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
    darkText: { color: '#E4E4DF', fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
    start: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: spacing.sm,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
    },
    startText: { fontFamily: fonts.semibold, fontSize: 14 },
    ask: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.primaryBorder,
      backgroundColor: colors.primaryTint,
    },
    askIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mic: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    recentTitle: { marginTop: spacing.xl, marginBottom: spacing.md },
    list: { borderRadius: radius.md, backgroundColor: colors.surface },
    item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
    itemBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    itemIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: colors.segmentTrack,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
