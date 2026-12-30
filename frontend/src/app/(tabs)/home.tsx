import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';

import { Screen } from '@/components/Screen';
import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useRequestStore } from '@/store/requestStore';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { initials, vehicleMeta, vehicleTitle } from '@/utils/format';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Screen 10 - Driver home: service button, active vehicle and AI shortcuts. */
export default function HomeScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const name = useOnboardingStore((s) => s.profile.fullName) || 'Driver';
  const city = useOnboardingStore((s) => s.profile.city);
  const vehicle = useActiveVehicle();
  const resetRequest = useRequestStore((s) => s.reset);

  const startRequest = () => {
    resetRequest(); // always begin a fresh request
    router.push('/request/issue');
  };

  return (
    <Screen edges={['top']}>
      {/* top bar */}
      <View style={styles.topBar}>
        <View style={styles.avatar}>
          <AppText style={styles.avatarText}>{initials(name)}</AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="caption">{greeting()}</AppText>
          <AppText variant="heading">{name}</AppText>
        </View>
        <Pressable
          onPress={() => router.push('/me/notifications')}
          accessibilityLabel="Notifications"
          style={styles.bell}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      {/* location */}
      <View style={styles.location}>
        <Ionicons name="location-outline" size={20} color={colors.primaryText} />
        <AppText style={styles.flex}>{city || 'Set pickup when requesting help'}</AppText>
      </View>

      {/* SOS */}
      <View style={styles.sosArea}>
        <SosButton onPress={startRequest} />
        <AppText variant="caption" style={styles.nearby}>
          Choose your issue and confirm pickup
        </AppText>
      </View>

      {/* active vehicle */}
      <View style={styles.card}>
        <View style={styles.vehicleIcon}>
          <Ionicons name="car-outline" size={22} color={colors.primaryText} />
        </View>
        <View style={styles.flex}>
          <AppText style={styles.overline}>ACTIVE VEHICLE</AppText>
          <AppText variant="heading" style={styles.vehicleName}>
            {vehicleTitle(vehicle)}
          </AppText>
          <AppText variant="caption">{vehicleMeta(vehicle)}</AppText>
        </View>
        <AppText variant="link" onPress={() => router.push('/me/vehicles')}>
          Change
        </AppText>
      </View>

      {/* AI shortcuts */}
      <View style={styles.tiles}>
        <Tile
          icon="camera-outline"
          title="AI diagnosis"
          text="Photo or engine sound"
          onPress={() => router.push('/ai/diagnose')}
        />
        <Tile
          icon="sparkles-outline"
          title="Ask AI"
          text="Describe symptoms"
          onPress={() => router.push('/ai/chat')}
        />
      </View>
    </Screen>
  );
}

/** Big orange SOS button with a soft pulsing halo. */
function SosButton({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 2200,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  return (
    <View style={styles.sosWrap}>
      <View style={styles.halo} />
      <Animated.View style={[styles.pulse, { opacity, transform: [{ scale }] }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Book Service, choose your issue"
        onPress={onPress}
        style={styles.sos}
      >
        <MaterialCommunityIcons name="car-wrench" size={34} color="#1E2226" />
        <AppText style={styles.sosText}>Book Service</AppText>
        <AppText variant="label" style={styles.tap}>
          Choose your issue
        </AppText>
      </Pressable>
    </View>
  );
}

function Tile({
  icon,
  title,
  text,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <Pressable onPress={onPress} style={[styles.card, styles.tile]}>
      <View style={styles.tileIcon}>
        <Ionicons name={icon} size={20} color={colors.primaryText} />
      </View>
      <View>
        <AppText variant="heading" style={styles.tileTitle}>
          {title}
        </AppText>
        <AppText variant="caption">{text}</AppText>
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: colors.primaryText, fontSize: 15 },
    bell: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.segmentTrack,
      alignItems: 'center',
      justifyContent: 'center',
    },
    location: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.lg,
      paddingHorizontal: spacing.lg,
      height: 48,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    sosArea: { alignItems: 'center', marginTop: spacing.md },
    sosWrap: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
    halo: {
      position: 'absolute',
      width: 232,
      height: 232,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(244,165,35,0.12)',
    },
    pulse: {
      position: 'absolute',
      width: 190,
      height: 190,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
    },
    sos: {
      width: 176,
      height: 176,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      shadowColor: colors.primary,
      shadowOpacity: 0.4,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      elevation: 8,
    },
    sosText: { fontSize: 24, lineHeight: 30, fontFamily: 'Inter_700Bold' },
    tap: { fontSize: 12 },
    nearby: { marginTop: spacing.sm },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    vehicleIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    overline: { fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 0.4, color: colors.textMuted },
    vehicleName: { fontSize: 18 },
    tiles: { flexDirection: 'row', gap: spacing.md },
    tile: { flex: 1, flexDirection: 'column', alignItems: 'flex-start', gap: spacing.lg, minHeight: 120 },
    tileIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileTitle: { fontSize: 15 },
  });
