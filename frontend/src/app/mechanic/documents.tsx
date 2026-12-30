import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { Card, List } from '@/components/Live';
import { useAction } from '@/hooks/useResource';
import { api, attach } from '@/services/client';
import { applyUser } from '@/services/session';
import { type User } from '@/services/types';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { InfoBanner } from '@/components/InfoBanner';
import { RegistrationScreen } from '@/components/RegistrationScreen';

import { askForPhoto } from '@/utils/pickImage';
const labels = [
  'CNIC front',
  'CNIC back',
  'Police certificate',
  'Driving licence',
  'Utility bill',
  ...Array.from({ length: 5 }, (_, i) => 'Workshop ' + (i + 1)),
];
export default function Documents() {
  const [images, setImages] = useState<Record<number, string>>({});
  const router = useRouter();
  const { busy, run } = useAction();
  const upload = () =>
    run(async () => {
      const form = new FormData();
      for (let i = 0; i < labels.length; i++)
        await attach(form, ['cnicFront', 'cnicBack', 'policeCert', 'license', 'utilityBill'][i] || 'workshopPics', images[i]);
      const { user } = await api<{ user: User }>('/auth/upload-docs', 'POST', form);
      applyUser(user);
      router.replace('/mechanic/selfie');
    });
  return (
    <RegistrationScreen
      step={3}
      stepName="Documents"
      footer={
        <Button
          title="Upload & continue"
          loading={busy}
          disabled={Object.keys(images).length !== labels.length}
          onPress={upload}
        />
      }
    >
      <AppText variant="title">Your documents</AppText>
      <List>
        <InfoBanner text="Use clear JPG or PNG images up to 10 MB each. A new submission requires a new review." />
        {labels.map((label, i) => (
          <Card
            key={label}
            onPress={() =>
              run(async () => {
                const image = await askForPhoto(label);
                if (image) setImages((old) => ({ ...old, [i]: image }));
              })
            }
          >
            <AppText variant="heading">{label}</AppText>
            {images[i] && <Image source={{ uri: images[i] }} style={{ height: 110 }} resizeMode="contain" />}
            <AppText variant="link">{images[i] ? 'Replace' : 'Add photo'}</AppText>
          </Card>
        ))}
      </List>
    </RegistrationScreen>
  );
}
