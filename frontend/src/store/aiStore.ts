import { create } from 'zustand';
import { api, attach } from '@/services/client';
export type DiagnoseMode = 'photo' | 'sound' | 'describe';
type Result = {
  issue: string;
  severity: string;
  action: string;
  mechanic: string;
  recommendedService: string;
  modelEngine: string;
  confidence?: number;
  speech?: { en?: string; ur?: string };
};
type Saved = { id: string; when: string; vehicle: string; result: Result };
type State = {
  mode: DiagnoseMode;
  recent: Saved[];
  setMode: (mode: DiagnoseMode) => void;
  diagnose: (mode: DiagnoseMode, input: string, vehicle: string) => Promise<Saved>;
};
export const useAiStore = create<State>((set) => ({
  mode: 'photo',
  recent: [],
  setMode: (mode) => set({ mode }),
  diagnose: async (mode, input, vehicle) => {
    const form = new FormData();
    form.append('mode', mode === 'sound' ? 'sound' : 'image');
    if (mode === 'describe') form.append('symptoms', input);
    else await attach(form, mode === 'photo' ? 'image' : 'audio', input, mode === 'sound');
    const { diagnosis } = await api<{ diagnosis: Result }>('/ai/diagnose', 'POST', form);
    const saved = { id: String(Date.now()), when: new Date().toLocaleString(), vehicle, result: diagnosis };
    set((s) => ({ recent: [saved, ...s.recent].slice(0, 20) }));
    return saved;
  },
}));
