import type { Point } from './types';

async function get(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Route provider unavailable');
  return response.json();
}

export async function getRoute(from: Point, to: Point, signal: AbortSignal) {
  const pair = (p: Point) => [p.longitude.toFixed(5), p.latitude.toFixed(5)].join(',');
  const result = await get('https://router.project-osrm.org/route/v1/driving/' +
    pair(from) + ';' + pair(to) + '?overview=simplified&geometries=geojson&alternatives=false', signal);
  const route = result.routes?.[0];
  if (!Number.isFinite(route?.duration) || !Number.isFinite(route.distance) || route.duration < 0 || route.distance < 0)
    throw new Error('No driving route found');
  const coordinates = route.geometry?.coordinates;
  const center = Array.isArray(coordinates) && coordinates.length > 2
    ? coordinates[Math.floor(coordinates.length / 2)] : undefined;
  const midpoint = Array.isArray(center) && center.length === 2 && center.every(Number.isFinite)
    && Math.abs(center[0]) <= 180 && Math.abs(center[1]) <= 90
    ? { longitude: Number(center[0].toFixed(2)), latitude: Number(center[1].toFixed(2)) } : undefined;
  return { midpoint, minutes:Math.ceil(route.duration / 60), km:(route.distance / 1000).toFixed(1) };
}

export async function getConditions(pin: Point, signal: AbortSignal) {
  const data = await get('https://api.open-meteo.com/v1/forecast?latitude=' + pin.latitude.toFixed(2) +
    '&longitude=' + pin.longitude.toFixed(2) + '&current=temperature_2m,weather_code,visibility', signal);
  const { temperature_2m: temp, weather_code: code, visibility } = data.current || {};
  if (![temp,code,visibility].every(Number.isFinite)) throw new Error('Weather unavailable');
  const warning = code >= 95 ? 'Thunderstorm' : visibility < 1000 || [45,48].includes(code)
    ? 'Reduced visibility' : [56,57,66,67,71,73,75,77,85,86].includes(code)
      ? 'Freezing precipitation or snow' : code >= 51 ? 'Precipitation' : '';
  return { temp, warning };
}
