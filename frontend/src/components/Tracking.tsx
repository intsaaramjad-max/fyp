import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import { MapFrame } from './MapFrame';
import { api } from '@/services/client';
import { locate } from '@/services/location';
import { getConditions, getRoute } from '@/services/route';
import type { Job, Point } from '@/services/types';
import { AppText } from './AppText';
import { Card } from './Live';
import { Button } from './Button';
import { InfoBanner } from './InfoBanner';

function PositionMap({ point }: { point: Point }) {
  const { latitude: lat, longitude: lon } = point;
  const box = [lon - 0.012, lat - 0.01, lon + 0.012, lat + 0.01].join(',');
  const uri = 'https://www.openstreetmap.org/export/embed.html?layer=mapnik&bbox=' + box + '&marker=' + lat + ',' + lon;
  return <MapFrame uri={uri} />;
}

export function Tracking({ job, mechanic, refresh }: { job:Job; mechanic:boolean; refresh:()=>void }) {
  const [sharing, share] = useState(false);
  const [map, showMap] = useState(false);
  const [error, setError] = useState('');
  const [eta, setEta] = useState('');
  const [midpoint, setMidpoint] = useState<Point>();
  const [weather, setWeather] = useState('');
  const [warning, setWarning] = useState('');
  const { latitude:lat, longitude:lng } = job.location;
  const { latitude:x, longitude:y } = job.mechanicLocation || {};
  const jobId = job.id;
  useFocusEffect(useCallback(() => {
    if (!mechanic || !sharing) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const point = await locate();
        if (!active) return;
        await api('/requests/' + jobId + '/location','PATCH',point);
        if (active) { refresh(); setError(''); }
      } catch {
        if (active) { setError('Sharing paused. Check GPS and your connection.'); share(false); }
        return;
      }
      if (active) timer = setTimeout(update, 12000);
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') { active = false; clearTimeout(timer); share(false); }
    });
    void update();
    return () => { active = false; clearTimeout(timer); subscription.remove(); share(false); };
  }, [mechanic, sharing, jobId, refresh]));

  useFocusEffect(useCallback(() => {
    if (!map || lat == null || lng == null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const to = { latitude:lat, longitude:lng };
    const load = () => Promise.all([getConditions(to,signal),
      midpoint ? getConditions(midpoint,signal).catch(() => null) : undefined]).then(([result,along]) => {
      if (signal.aborted) return;
      setWeather(result.temp + ' °C at pickup · Open-Meteo');
      setWarning([result.warning && 'Pickup · ' + result.warning,
        along === null ? 'Route weather unavailable' : along?.warning && 'Along route · ' + along.warning]
        .filter(Boolean).join(' / '));
    }).catch(() => { if (!signal.aborted) { setWeather('Weather unavailable'); setWarning(''); } });
    void load();
    const timer = setInterval(load, 300000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [map,lat,lng,midpoint]));

  useFocusEffect(useCallback(() => {
    if (!map || x == null || y == null || lat == null || lng == null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = () => getRoute({latitude:x,longitude:y},{latitude:lat,longitude:lng},signal)
      .then(result => {
        if (signal.aborted) return;
        setEta(result.km + ' km · ETA ' + result.minutes + ' min · OSRM');
        const next = result.midpoint;
        setMidpoint(prev => prev?.latitude === next?.latitude && prev?.longitude === next?.longitude ? prev : next);
      })
      .catch(() => { if (!signal.aborted) { setMidpoint(undefined); setEta('Driving route unavailable. Confirm directions with the mechanic.'); } });
    void load();
    const timer = setInterval(load, 60000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [map,x,y,lat,lng]));

  return <Card>
    <AppText variant="heading">Mechanic location</AppText>
    {mechanic && <>
      <AppText variant="caption">Updates every 12 seconds while this screen is open.</AppText>
      <Button title={sharing ? 'Stop sharing' : 'Share live location'} onPress={() => share(!sharing)} />
    </>}
    {!!error && <InfoBanner text={error} />}
    {job.mechanicLocation?.updatedAt ? <AppText>Last update · {new Date(job.mechanicLocation.updatedAt).toLocaleTimeString()}</AppText>
      : <AppText>Waiting for the first GPS update.</AppText>}
    <AppText variant="caption">Viewing the map sends coordinates to OpenStreetMap, OSRM and Open-Meteo. ETA excludes traffic.</AppText>
    <Button variant="text" title={map ? 'Hide map' : 'View map and route conditions'} onPress={() => showMap(!map)} />
    {map && <>
      {job.mechanicLocation && <PositionMap point={job.mechanicLocation} />}
      {lat == null || lng == null ? <AppText>ETA needs a pickup pin.</AppText> : <>
        {!!eta && <AppText>{eta}</AppText>}
        {!!weather && <AppText>{weather}</AppText>}
        {!!warning && <InfoBanner text={warning} />}
      </>}
    </>}
  </Card>;
}
