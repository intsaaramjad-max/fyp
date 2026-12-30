import { create } from 'zustand';
import type { IssueId } from '@/constants/issues';
import type { Point } from '@/services/types';
export type VehicleSpot = 'Road shoulder' | 'Parking' | 'On the road';
type Draft = { issue: IssueId | null; notes: string; landmark: string; spot: VehicleSpot; point?: Point };
const initial: Draft = { issue: null, notes: '', landmark: '', spot: 'Road shoulder', point: undefined };
export const useRequestStore = create<Draft & { patch: (p: Partial<Draft>) => void; reset: () => void }>(
  (set) => ({
    ...initial,
    patch: (p) => set(p),
    reset: () => set(initial),
  }),
);
