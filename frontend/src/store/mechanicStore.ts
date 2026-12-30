import { create } from 'zustand';

import type { Fuel, Transmission, VehicleType } from '@/store/onboardingStore';

type State = {
  // --- registration (screens 25-29) ---
  name: string;
  cnic: string; // digits only
  city: string;
  radiusKm: number;
  workshop: string;
  types: VehicleType[];
  fuels: Fuel[];
  gears: Transmission[];
  services: string[]; // issue ids
  tow: boolean;
  patch: (change: Partial<State>) => void;
};
export const useMechanicStore = create<State>((set) => ({
  name: '',
  cnic: '',
  city: '',
  workshop: '',
  radiusKm: 10,
  services: [],
  tow: false,
  types: ['car', 'bike'],
  fuels: ['Petrol', 'Diesel'],
  gears: ['Automatic', 'Manual'],
  patch: (change) => set(change),
}));
