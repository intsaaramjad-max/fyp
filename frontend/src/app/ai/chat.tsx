import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Card, List } from '@/components/Live';
import { useAction } from '@/hooks/useResource';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { InfoBanner } from '@/components/InfoBanner';
import { TextField } from '@/components/TextField';
import { VehicleChip } from '@/components/VehicleChip';

import { useAiStore } from '@/store/aiStore';
import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import { vehicleTitle } from '@/utils/format';
export default function Ask() {
  const [text, setText] = useState('');
  const [history, setHistory] = useState<{ text: string; id: string; issue: string }[]>([]);
  const { busy, run } = useAction();
  const vehicle = useActiveVehicle();
  const router = useRouter();
  const send = () =>
    run(async () => {
      const { result, id } = await useAiStore
        .getState()
        .diagnose('describe', text.trim(), vehicleTitle(vehicle));
      setHistory((h) => [...h, { text, id, issue: result.issue }]);
      setText('');
    });
  return (
    <Screen
      headerTitle="Ask RoadRescue AI"
      footer={
        <>
          <TextField
            label="Describe symptoms"
            value={text}
            onChangeText={setText}
            editable={!busy}
            maxLength={1000}
            placeholder="My car is overheating"
          />
          <Button title="Send" disabled={!text.trim()} loading={busy} onPress={send} />
        </>
      }
    >
      <VehicleChip />
      <List>
        <InfoBanner text="Describe one vehicle issue at a time. This tool matches symptoms to known faults." />
        {history.map((h) => (
          <Card key={h.id} onPress={() => router.push({ pathname: '/ai/result', params: { id: h.id } })}>
            <AppText variant="caption">{h.text}</AppText>
            <AppText variant="heading">{h.issue}</AppText>
            <AppText variant="link">See details</AppText>
          </Card>
        ))}
        <Button title="Use photo or sound" variant="text" onPress={() => router.push('/ai/diagnose')} />
      </List>
    </Screen>
  );
}
