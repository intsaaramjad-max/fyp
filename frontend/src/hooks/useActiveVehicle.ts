import { useVehiclesStore } from '@/store/vehiclesStore';
import type { Vehicle } from '@/store/onboardingStore';

const EMPTY: Vehicle = { type: 'car', fuel: '', transmission: '', make: '', model: '', plate: '', year: '' };

/** The vehicle the user is requesting help for (chosen in Account → My vehicles). */
export function useActiveVehicle(): Vehicle {
  const vehicle = useVehiclesStore((s) => s.vehicles.find((v) => v.id === s.activeId));
  return vehicle ?? EMPTY;
}
