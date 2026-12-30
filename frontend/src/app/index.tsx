import { landing, useSession } from '@/services/session';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { radius, useStyles, type Palette } from '@/theme';

/** Screen 1 - Splash. Shows the logo for a moment, then moves to language selection. */
export default function SplashScreenPage() {
  const styles = useStyles(createStyles);
  const router = useRouter();

  useEffect(() => {
    const delay = Platform.OS === 'web' ? 600 : 1400;
    const timer = setTimeout(() => router.replace(landing(useSession.getState().user)), delay);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <Screen centered>
      <Pressable style={styles.center} onPress={() => router.replace(landing(useSession.getState().user))}>
        {/* The logo image has a light background, so it always sits on a light card (also in dark mode). */}
        <View style={styles.logoCard}>
          <Image source={require('@/../assets/images/logo.png')} style={styles.logo} resizeMode="contain" />
        </View>
        <AppText variant="title" style={styles.name}>
          RoadRescue AI
        </AppText>
        <AppText variant="subtitle">Intelligent roadside support, anytime.</AppText>
      </Pressable>

      <View style={styles.dots}>
        <View style={[styles.dot, styles.dotActive]} />
        <View style={styles.dot} />
        <View style={styles.dot} />
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    center: { alignItems: 'center', gap: 10 },
    logoCard: { padding: 12, borderRadius: radius.lg, backgroundColor: '#F6F6F2' },
    logo: { width: 180, height: 135 },
    name: { marginTop: 6, fontSize: 24 },
    dots: { position: 'absolute', bottom: 24, alignSelf: 'center', flexDirection: 'row', gap: 6 },
    dot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: colors.border },
    dotActive: { backgroundColor: colors.primary },
  });
