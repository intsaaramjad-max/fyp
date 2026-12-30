import { useCallback, useState, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, report, listen } from '@/services/client';

export function useResource<T>(path: string, interval = 0) {
  const [result, setResult] = useState<{ path: string; data: T }>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const latest = useRef(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useFocusEffect(
    useCallback(() => {
      if (!path) return;
      latest.current = revision;
      let active = true;
      const event = path.startsWith('/chat/')
        ? 'chat:message'
        : path.startsWith('/requests/SR-')
          ? 'mechanic:location'
          : '';
      const events = event === 'chat:message' ? [event, 'chat:read', 'connect'] : event ? [event] : [];
      const subscriptions = events.map(name => listen(name, refresh));
      let timer: ReturnType<typeof setTimeout>;
      async function load() {
        try {
          const data = await api<T>(path);
          if (active && latest.current === revision) {
            setError('');
            setResult({ path, data });
          }
        } catch (e) {
          if (active) setError(e instanceof Error ? e.message : 'Unable to load');
        }
        if (active && interval) timer = setTimeout(load, interval);
      }
      void load();
      return () => {
        active = false;
        subscriptions.forEach(unsubscribe => unsubscribe?.());
        clearTimeout(timer);
      };
    }, [path, interval, revision, refresh]),
  );
  return { data: result?.path === path ? result.data : undefined, error, refresh };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(work: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      report(error);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}
