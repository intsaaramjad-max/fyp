import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Language = 'en' | 'ur';
export type Role = 'driver' | 'mechanic';
export type VehicleType = 'car' | 'bike';
export type Fuel = 'Petrol' | 'Diesel' | 'Hybrid' | 'Electric';
export type Transmission = 'Manual' | 'Automatic';

export type Profile = {
  fullName: string;
  email: string;
  city: string;
  emergencyContact: string;
};

export type Vehicle = {
  type: VehicleType;
  fuel: Fuel | '';
  transmission: Transmission | '';
  make: string;
  model: string;
  year: string;
  plate: string;
};

type State = {
  language: Language;
  role: Role;
  phone: string; // digits only, without country code, e.g. "3001234567"
  profile: Profile;
  vehicle: Vehicle | null;

  setLanguage: (language: Language) => void;
  setRole: (role: Role) => void;
  setPhone: (phone: string) => void;
  setProfile: (profile: Profile) => void;
  setVehicle: (vehicle: Vehicle | null) => void;
};

/**
 * Everything the user enters during onboarding.
 * (Like a small Redux slice: screens read with `useOnboardingStore(s => s.x)`
 * and write with the setters.)
 */
export const useOnboardingStore = create<State>()(
  persist(
    (set) => ({
      language: 'en',
      role: 'driver',
      phone: '',
      profile: { fullName: '', email: '', city: 'Lahore', emergencyContact: '' },
      vehicle: null,

      setLanguage: (language) => set({ language }),
      setRole: (role) => set({ role }),
      setPhone: (phone) => set({ phone }),
      setProfile: (profile) => set({ profile }),
      setVehicle: (vehicle) => set({ vehicle }),
    }),
    {
      name: 'roadrescue-onboarding',
      storage: createJSONStorage(() => AsyncStorage),
      // Only the language is remembered between launches; the rest of onboarding starts fresh.
      partialize: (state) => ({ language: state.language }),
    },
  ),
);
