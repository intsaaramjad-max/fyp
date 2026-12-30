import { useRouter, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { Card, List, Status, address } from '@/components/Live';
import { useAction, useResource } from '@/hooks/useResource';
import { api, report } from '@/services/client';
import { useSession } from '@/services/session';
import { type Job } from '@/services/types';
import { money } from '@/utils/format';
import { showAlert } from '@/utils/alert';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { InfoBanner } from '@/components/InfoBanner';
import { TextField } from '@/components/TextField';

import { Tracking } from '@/components/Tracking';

export default function JobDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useSession((s) => s.user);
  const router = useRouter();
  const mechanic = user?.role === 'MECHANIC';
  const driver = user?.role === 'DRIVER';
  const path = '/requests/' + id;
  const q = useResource<{ request: Job }>(path, 6000);
  const j = q.data?.request;
  const sandbox = useResource<{ available: boolean }>(
    driver && j?.status === 'COMPLETED' && j.paymentStatus === 'UNPAID' ? '/payments/sandbox' : '',
  );
  const review = useResource<{ hasReviewed: boolean }>(
    driver && j?.status === 'COMPLETED' ? '/feedback/request/' + id : '',
  );
  const [cost, setCost] = useState('');
  const [distance, setDistance] = useState('');
  const [summary, setSummary] = useState('');
  const rating = useResource<{stats:{ trustScore:number | null; completedJobs:number }}>(
    driver && j?.mechanicId ? '/feedback/mechanic/' + j.mechanicId : '',
  );
  const action = (route: string, leave = false) => run(async () => {
    await api(path + '/' + route, 'PATCH');
    if (leave) router.replace('/jobs');
    else q.refresh();
  });
  const { busy, run } = useAction();
  const update = (status: Job['status']) =>
    run(async () => {
      await api(path + '/status', 'PATCH', {
        status,
        cost: status === 'COMPLETED' ? Number(cost) : undefined,
        distanceCharge: status === 'COMPLETED' ? Number(distance) : undefined,
        repairSummary: status === 'COMPLETED' ? summary : undefined,
      });
      q.refresh();
    });
  const v = j?.vehicleDetails;
  const active = j && ['ACCEPTED', 'IN_PROGRESS'].includes(j.status);
  const pin = driver ? j?.mechanicLocation : j?.location;
  const target =
    pin?.latitude != null && pin.longitude != null
      ? [pin.latitude, pin.longitude].join(',')
      : mechanic
        ? j?.location.address
        : '';
  const close = () => router.replace(driver ? '/activity' : mechanic ? '/jobs' : '/requests');
  return (
    <Screen headerTitle="Service request" onClose={close}>
      <Status query={q} />
      {j && (
        <List>
          <Badge label={j.status.replace('_', ' ')} tone="primary" />
          <AppText variant="title">{j.serviceType}</AppText>
          <AppText variant="caption">
            {new Date(j.createdAt).toLocaleString()} · {id}
          </AppText>
          {driver && j.status === 'PENDING' && (
            <InfoBanner text="Finding mechanics. You can return to Activity while you wait." />
          )}
          <Card>
            <AppText variant="heading">Pickup location</AppText>
            <AppText>{address(j)}</AppText>
            {!!v && (
              <AppText>
                {typeof v === 'string'
                  ? v
                  : [v.make, v.model, v.plate].filter((x) => typeof x === 'string').join(' ')}
              </AppText>
            )}
            {!!j.notes && <AppText>{j.notes}</AppText>}
            {!!target && (
              <Button
                variant="text"
                icon="map-outline"
                title={driver ? 'Last mechanic location' : 'Directions'}
                onPress={() =>
                  Linking.openURL(
                    'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(target),
                  ).catch(report)
                }
              />
            )}
          </Card>
          {!!j.mechanicName && (
            <Card>
              <AppText variant="heading">{mechanic ? j.driverName : j.mechanicName}</AppText>
              {driver && rating.data?.stats?.trustScore != null && (
                <AppText>Trust {rating.data.stats.trustScore}/100 · {rating.data.stats.completedJobs} completed</AppText>
              )}
              {driver && active && !!j.mechanicPhone && (
                <Button title="Call mechanic" icon="call-outline" variant="text"
                  onPress={() => Linking.openURL('tel:' + j.mechanicPhone?.replace(/[^+0-9]/g, '')).catch(report)} />
              )}
              {mechanic && !!j.driverPhone && (
                <Button
                  variant="text"
                  title="Call driver"
                  icon="call-outline"
                  onPress={() =>
                    Linking.openURL('tel:' + j.driverPhone?.replace(/[^+0-9]/g, '')).catch(report)
                  }
                />
              )}
              {(mechanic || driver) && (
                <Button
                  title="Chat"
                  icon="chatbubble-outline"
                  onPress={() => router.push({ pathname: '/service/chat', params: { id } })}
                />
              )}
            </Card>
          )}
          {mechanic && j.status === 'PENDING' && (
            <Button title="Accept job" loading={busy} onPress={() => update('ACCEPTED')} />
          )}
          {mechanic && j.status === 'PENDING' && (
            <Button title="Decline job" variant="text" loading={busy} onPress={() => action('decline', true)} />
          )}
          {active && (mechanic || driver) && <Tracking key={j.id} job={j} mechanic={mechanic} refresh={q.refresh} />}
          {j.arrivedAt && <AppText>Arrival · {new Date(j.arrivedAt).toLocaleString()}</AppText>}
          {mechanic && j.status === 'ACCEPTED' && !j.arrivedAt && (
            <Button title="I have arrived" loading={busy} onPress={() => action('arrival')} />
          )}
          {mechanic && j.status === 'ACCEPTED' && (
            <Button title="Start work" loading={busy} onPress={() => update('IN_PROGRESS')} />
          )}
          {mechanic && j.status === 'IN_PROGRESS' && (
            <>
              <TextField
                label="Service cost (Rs.)"
                keyboardType="decimal-pad"
                value={cost}
                onChangeText={setCost}
              />
              <TextField label="Distance charge (Rs.)" keyboardType="decimal-pad" value={distance}
                placeholder="0" onChangeText={setDistance} />
              <TextField label="Repair summary" multiline maxLength={1000} value={summary} onChangeText={setSummary} />
              <Button
                title="Complete job"
                loading={busy}
                disabled={!Number.isFinite(+cost) || +cost <= 0 || !Number.isFinite(+distance) || +distance < 0}
                onPress={() => update('COMPLETED')}
              />
            </>
          )}
          {driver && ['PENDING', 'ACCEPTED'].includes(j.status) && (
            <Button
              title="Cancel request"
              variant="text"
              loading={busy}
              onPress={() =>
                showAlert('Cancel request?', j.serviceType, [
                  { text: 'Keep', style: 'cancel' },
                  { text: 'Cancel request', onPress: () => update('CANCELLED') },
                ])
              }
            />
          )}
          {j.status === 'COMPLETED' && (
            <Card>
              <AppText variant="heading">Cash · {j.paymentStatus}</AppText>
              {!!j.repairSummary && <AppText raw>{j.repairSummary}</AppText>}
              <AppText>Service · {money(j.repairCharge ?? +j.cost)}</AppText>
              <AppText>Distance · {money(j.distanceCharge ?? 0)}</AppText>
              <AppText>Fee · {money(j.securityFee)}</AppText>
              <AppText variant="heading">Total · {money(j.totalAmount)}</AppText>
              {j.receivedAt && <AppText>Received · {new Date(j.receivedAt).toLocaleString()}</AppText>}
              {mechanic && j.paymentStatus !== 'PAID' && (
                <Button title="Confirm cash received" loading={busy} onPress={() =>
                  showAlert('Confirm cash received?', money(j.totalAmount), [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Cash received', onPress: () => action('receipt') },
                  ])} />
              )}
              {j.driverPaidAt && j.paymentStatus !== 'PAID' &&
                <InfoBanner text="Driver reported payment. Waiting for mechanic confirmation." />}
              {driver && !j.driverPaidAt && j.paymentStatus !== 'PAID' && (
                <Button
                  title="Confirm I paid cash"
                  loading={busy}
                  onPress={() =>
                    run(async () => {
                      await api(path + '/confirm-payment', 'PATCH');
                      q.refresh();
                    })
                  }
                />
              )}
              {driver && j.sandboxVerified && (
                <InfoBanner text="Safepay sandbox verified. Test only. Your cash bill is unchanged." />
              )}
              {driver && j.paymentStatus === 'UNPAID' && sandbox.data?.available && !j.sandboxVerified && (
                <>
                  <InfoBanner text="Safepay sandbox uses test cards only. No money moves. Return here to verify the test." />
                  <Button
                    title="Test Safepay checkout"
                    variant="text"
                    loading={busy}
                    onPress={() =>
                      run(async () => {
                        const { url } = await api<{ url: string }>('/payments/sandbox/' + id + '/checkout', 'POST');
                        if (!url.startsWith('https://sandbox.api.getsafepay.com/embedded/?'))
                          throw new Error('Unexpected checkout address.');
                        await Linking.openURL(url);
                      })
                    }
                  />
                  <Button
                    title="Verify sandbox payment"
                    loading={busy}
                    onPress={() =>
                      run(async () => {
                        const result = await api<{ verified: boolean }>('/payments/sandbox/' + id + '/verify', 'POST');
                        if (!result.verified) showAlert('Sandbox payment is still pending');
                        q.refresh();
                      })
                    }
                  />
                </>
              )}
              {review.data?.hasReviewed === false && (
                <Button
                  title="Rate your mechanic"
                  onPress={() => router.push({ pathname: '/service/rate', params: { id } })}
                />
              )}
            </Card>
          )}
        </List>
      )}
    </Screen>
  );
}
