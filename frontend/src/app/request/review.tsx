import { useRouter } from 'expo-router';
import { RequestScreen } from '@/components/RequestScreen';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, List } from '@/components/Live';
import { InfoBanner } from '@/components/InfoBanner';
import { useRequestStore } from '@/store/requestStore';
import { useActiveVehicle } from '@/hooks/useActiveVehicle';
import { useAction } from '@/hooks/useResource';
import { getIssue } from '@/constants/issues';
import { vehicleTitle } from '@/utils/format';
import { api } from '@/services/client';
import type { Job } from '@/services/types';

export default function Review() {
  const router = useRouter();
  const { busy, run } = useAction();
  const draft = useRequestStore();
  const issue = getIssue(draft.issue);
  const vehicle = useActiveVehicle();
  const submit = () =>
    run(async () => {
      const { request } = await api<{ request: Job }>('/requests', 'POST', {
        serviceType: issue?.title,
        location: { ...draft.point, address: draft.landmark.trim() || undefined },
        vehicleDetails: vehicle.make ? vehicle : '',
        notes: [draft.spot, draft.notes.trim()].filter(Boolean).join(' · '),
      });
      draft.reset();
      router.dismissTo({ pathname: '/service/details', params: { id: request.id } });
    });
  return (
    <RequestScreen
      step={4}
      stepName="Review"
      footer={
        <Button
          title="Request help"
          loading={busy}
          disabled={!issue || (!draft.point && !draft.landmark.trim())}
          onPress={submit}
        />
      }
    >
      <AppText variant="title">Review request</AppText>
      <List>
        <Card>
          <AppText variant="heading">{issue?.title}</AppText>
          <AppText>{vehicleTitle(vehicle)}</AppText>
          <AppText>{draft.notes}</AppText>
        </Card>
        <Card>
          <AppText variant="heading">Pickup location</AppText>
          <AppText>{draft.landmark}</AppText>
          {draft.point && (
            <AppText>
              {draft.point.latitude}, {draft.point.longitude}
            </AppText>
          )}
          <AppText>{draft.spot}</AppText>
        </Card>
        <InfoBanner text="Agree on the service cost with the mechanic first. Pay cash after service, including a 10% fee rounded to the nearest rupee." />
      </List>
    </RequestScreen>
  );
}
