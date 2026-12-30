import { useRouter } from 'expo-router';
import { RequestScreen } from '@/components/RequestScreen';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { List } from '@/components/Live';
import { useRequestStore } from '@/store/requestStore';

export default function Details() {
  const { notes, patch } = useRequestStore();
  const router = useRouter();
  const next = () => router.push('/request/location');
  return (
    <RequestScreen
      step={2}
      stepName="Details"
      footer={<Button title={notes.trim() ? 'Continue' : 'Skip'} onPress={next} />}
    >
      <AppText variant="title">Tell the mechanic more</AppText>
      <List>
        <AppText variant="subtitle">Optional, but it helps them bring the right parts.</AppText>
        <TextField
          label="Notes"
          value={notes}
          onChangeText={(notes) => patch({ notes })}
          maxLength={950}
          placeholder="What happened?"
          multiline
        />
        <Button
          title="Diagnose a photo or engine sound"
          variant="text"
          icon="camera-outline"
          onPress={() => router.push('/ai/diagnose')}
        />
      </List>
    </RequestScreen>
  );
}
