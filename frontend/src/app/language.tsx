import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { InfoBanner } from '@/components/InfoBanner';
import { OptionCard } from '@/components/OptionCard';
import { Screen } from '@/components/Screen';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useStyles, type Palette } from '@/theme';

/** Screen 2 - Choose language (English / Urdu). */
export default function LanguageScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const language = useOnboardingStore((s) => s.language);
  const setLanguage = useOnboardingStore((s) => s.setLanguage);

  return (
    <Screen footer={<Button title="Continue" arrow onPress={() => router.push('/role')} />}>
      <View style={styles.heading}>
        <AppText variant="title" raw>
          Choose your language
        </AppText>
        <AppText variant="title" style={styles.urdu}>
          اپنی زبان منتخب کریں
        </AppText>
      </View>

      <View style={styles.list}>
        <OptionCard
          icon="globe-outline"
          title="English"
          subtitle="Continue in English"
          selected={language === 'en'}
          onPress={() => setLanguage('en')}
        />
        <OptionCard
          icon="globe-outline"
          title="اردو"
          subtitle="اردو میں جاری رکھیں"
          selected={language === 'ur'}
          onPress={() => setLanguage('ur')}
        />
        <InfoBanner text="You can change the language anytime in Settings." />
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    heading: { marginTop: 40, marginBottom: 24, gap: 4 },
    urdu: { fontSize: 24, lineHeight: 40 },
    list: { gap: 12 },
  });
