import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { Card, List, Status } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api, documentImage } from '@/services/client';
import { type User } from '@/services/types';
import { showAlert } from '@/utils/alert';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';

const docs = [
  'cnicFront',
  'cnicBack',
  'policeCert',
  'license',
  'utilityBill',
  ...Array.from({ length: 5 }, (_, i) => 'workshopPics/' + i),
];
export default function Account() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useResource<{ users: User[] }>('/admin/users');
  const u = q.data?.users.find((u) => u.id === id);
  const path = '/admin/users/' + id;
  const { busy, run } = useAction();
  const [preview, setPreview] = useState('');
  const update = (action: string, body: object) =>
    showAlert('Confirm change', u?.fullName + ' · ' + action, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        onPress: () =>
          run(async () => {
            await api(path + '/' + action, 'PATCH', body);
            q.refresh();
          }),
      },
    ]);
  return (
    <Screen headerTitle="User details">
      <Status query={q} />
      {u && (
        <List>
          <Avatar name={u.fullName} size={56} />
          <AppText variant="title">{u.fullName}</AppText>
          <AppText>
            {u.role} · {u.email}
          </AppText>
          <AppText>
            {u.phone} · {u.city}
          </AppText>
          {u.role === 'MECHANIC' && (
            <>
              <Badge label={u.verificationStatus} />
              <Card>
                <AppText variant="heading">{u.workshopName}</AppText>
                <AppText>CNIC · {u.cnicNumber}</AppText>
                <AppText>Face check · {u.biometricMatchStatus || 'Not submitted'}</AppText>
                {u.documents?.cnicFront &&
                  docs.map((field) => (
                    <AppText
                      variant="link"
                      key={field}
                      onPress={() =>
                        run(async () => setPreview(await documentImage(path + '/documents/' + field)))
                      }
                    >
                      {field}
                    </AppText>
                  ))}
                {!!preview && (
                  <Image style={{ height: 320 }} resizeMode="contain" source={{ uri: preview }} />
                )}
              </Card>
              <Button
                title="Approve"
                disabled={!u.documents?.license || !u.documents.utilityBill || !u.faceVerified || u.verificationStatus === 'APPROVED'}
                loading={busy}
                onPress={() => update('verify', { verificationStatus: 'APPROVED' })}
              />
              <Button
                title="Reject"
                variant="text"
                loading={busy}
                onPress={() => update('verify', { verificationStatus: 'REJECTED' })}
              />
            </>
          )}
          {u.role !== 'ADMIN' && (
            <Button
              title={u.isActive ? 'Suspend account' : 'Reactivate account'}
              variant="text"
              loading={busy}
              onPress={() => update('status', { isActive: !u.isActive })}
            />
          )}
        </List>
      )}
    </Screen>
  );
}
