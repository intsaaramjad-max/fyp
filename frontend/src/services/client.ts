import { io, type Socket } from 'socket.io-client';
import { Platform } from 'react-native';
import { showAlert } from '@/utils/alert';

import { API_URL } from '@/config/api.config';

export const base = API_URL;

let token = '';
let socket: Socket | undefined;
export function listen(event: string, refresh: () => void) {
  if (!token) return;
  if (!socket) socket = io(base.replace(/\/api$/, ''), { auth: { token }, transports: ['websocket'] });
  const connection = socket;
  connection.on(event, refresh);
  return () => {
    connection.off(event, refresh);
  };
}
let expired = () => {};
export function authorize(value: string, onExpire = () => {}) {
  socket?.disconnect();
  socket = undefined;
  token = value;
  expired = onExpire;
}
export function report(error: unknown) {
  showAlert('RoadRescue', error instanceof Error ? error.message : 'Please try again.');
}
export async function api<T = unknown>(path: string, method = 'GET', body?: object): Promise<T> {
  const sent = token;
  const controller = new AbortController();
  const multipart = body instanceof FormData;
  const timer = setTimeout(() => controller.abort(), multipart ? 90000 : 20000);
  try {
    const response = await fetch(base + path, {
      method,
      signal: controller.signal,
      headers: {
        ...(sent ? { Authorization: 'Bearer ' + sent } : {}),
        ...(body && !multipart ? { 'Content-Type': 'application/json' } : {}),
      },
      body: multipart ? body : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (sent !== token) throw new Error('Session changed.');
    if (response.status === 401 && sent) expired();
    if (!response.ok || !data)
      throw new Error(data?.message || data?.error || 'Request failed (' + response.status + ')');
    return data;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Connection timed out. Check your network and try again.');
    if (error instanceof TypeError) throw new Error('Unable to reach RoadRescue. Check your internet connection.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function attach(form: FormData, field: string, uri: string, audio = false) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    const ext = blob.type.split('/')[1]?.split(';')[0] || (audio ? 'webm' : 'jpg');
    form.append(field, blob, field + '.' + ext);
  } else {
    const ext = audio ? 'm4a' : uri.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    form.append(field, {
      uri,
      name: field + '.' + ext,
      type: audio ? 'audio/mp4' : ext === 'png' ? 'image/png' : 'image/jpeg',
    } as unknown as Blob);
  }
}

export async function documentImage(path: string) {
  const response = await fetch(base + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!response.ok) throw new Error('Document unavailable');
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('This document has no image preview.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read document.'));
    reader.readAsDataURL(blob);
  });
}
