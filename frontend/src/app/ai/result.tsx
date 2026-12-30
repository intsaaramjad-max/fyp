import { useRouter, useLocalSearchParams, Redirect } from 'expo-router';
import { Card, List } from '@/components/Live';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { InfoBanner } from '@/components/InfoBanner';

import * as Speech from 'expo-speech';
import { useAiStore } from '@/store/aiStore';
import { useRequestStore } from '@/store/requestStore';
import { useOnboardingStore } from '@/store/onboardingStore';
export default function Result() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useAiStore((s) => s.recent.find((d) => d.id === id));
  const lang = useOnboardingStore((s) => s.language);
  const result = item?.result;
  if (!result) return <Redirect href="/ai-assist" />;
  const help = () => {
    const store = useRequestStore.getState();
    store.reset();
    store.patch({
      issue:
        result.recommendedService === 'Flat Tire'
          ? 'tyre'
          : result.recommendedService === 'Battery'
            ? 'battery'
            : 'towing',
      notes: result.issue,
    });
    router.push('/request/details');
  };
  const advice = result.speech?.[lang] || result.action;
  return (
    <Screen headerTitle="AI diagnosis" footer={<Button title="Request help" onPress={help} />}>
      <List>
        <Badge label={result.severity} tone="warning" />
        <AppText variant="title">{result.issue}</AppText>
        <AppText variant="caption">
          {item.vehicle} · {result.modelEngine}
        </AppText>
        {result.confidence != null && <AppText>Model score · {result.confidence}%</AppText>}
        <Card>
          <AppText variant="heading">Next steps</AppText>
          <AppText>{advice}</AppText>
          <Button
            title="Listen"
            variant="text"
            icon="volume-high-outline"
            onPress={() => Speech.speak(advice, { language: lang === 'ur' ? 'ur-PK' : 'en-US' })}
          />
        </Card>
        <Card>
          <AppText variant="heading">{result.recommendedService}</AppText>
          <AppText>{result.mechanic}</AppText>
        </Card>
        <InfoBanner text="This is a preliminary suggestion. Have a qualified mechanic confirm the issue." />
      </List>
    </Screen>
  );
}
