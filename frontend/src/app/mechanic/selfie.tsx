import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { Card, List } from '@/components/Live';
import { useAction } from '@/hooks/useResource';
import { api, attach } from '@/services/client';
import { applyUser } from '@/services/session';
import { type User } from '@/services/types';
import { showAlert } from '@/utils/alert';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { RegistrationScreen } from '@/components/RegistrationScreen';

import { pickImage } from '@/utils/pickImage';
const angles = ['front', 'right', 'left'];
export default function Selfie() {
  const [images, setImages] = useState<Record<string, string>>({});
  const router = useRouter();
  const { busy, run } = useAction();
  const verify = () =>
    run(async () => {
      const form = new FormData();
      for (const field of angles) await attach(form, field, images[field]);
      const result = await api<{ user: User; isMatch: boolean; message: string }>(
        '/ai/verify-mechanic-biometric',
        'POST',
        form,
      );
      applyUser(result.user);
      if (result.isMatch) router.replace('/mechanic/review');
      else showAlert('Verification', result.message || 'Try again in good light.');
    });
  return (
    <RegistrationScreen
      step={4}
      stepName="Face verification"
      footer={
        <>
          <Button
            title="Verify"
            loading={busy}
            disabled={Object.keys(images).length !== 3}
            onPress={verify}
          />
          <Button
            title="Application status"
            variant="text"
            onPress={() => router.replace('/mechanic/review')}
          />
        </>
      }
    >
      <AppText variant="title">Take three selfies</AppText>
      <List>
        {angles.map((field) => (
          <Card
            key={field}
            onPress={() =>
              run(async () => {
                const uri = await pickImage('camera', true);
                if (uri) setImages((old) => ({ ...old, [field]: uri }));
              })
            }
          >
            <AppText variant="heading">Face {field}</AppText>
            {images[field] && (
              <Image source={{ uri: images[field] }} style={{ height: 105 }} resizeMode="contain" />
            )}
            <AppText variant="link">{images[field] ? 'Retake' : 'Take photo'}</AppText>
          </Card>
        ))}
      </List>
    </RegistrationScreen>
  );
}
