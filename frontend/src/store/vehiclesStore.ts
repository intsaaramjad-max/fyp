import { api, report } from '@/services/client';
import type { VehicleRow } from '@/services/types';
import { create } from 'zustand';

import type { Vehicle } from '@/store/onboardingStore';

export type SavedVehicle = Vehicle & { id: string };

type State = {
  vehicles: SavedVehicle[];
  /** The vehicle new requests are for. */
  activeId: string;
  add: (vehicle: Vehicle) => Promise<void>;
  select: (id: string) => void;
  remove: (id: string) => void;
};

export function syncVehicles(rows: VehicleRow[]) {
  const vehicles: SavedVehicle[] = rows.map((v) => ({
    id: v.id,
    make: v.make,
    model: v.model,
    year: v.year,
    plate: v.plateNumber,
    type: /bike|motorcycle/i.test(v.vehicleType) ? ('bike' as const) : ('car' as const),
    fuel: v.fuel || '',
    transmission: v.transmission || '',
  }));
  useVehiclesStore.setState({ vehicles, activeId: (rows.find((v) => v.isPrimary) || rows[0])?.id || '' });
}

const path = '/profile/vehicles';
async function update(route: string, method: string) {
  const data = await api<{ vehicles: VehicleRow[] }>(path + route, method);
  syncVehicles(data.vehicles);
}
export const useVehiclesStore = create<State>(() => ({
  vehicles: [],
  activeId: '',
  add: async ({ type, plate, ...fields }) => {
    const { vehicle } = await api<{ vehicle: VehicleRow }>(path, 'POST', {
      ...fields,
      vehicleType: type,
      plateNumber: plate,
    });
    await update('/' + vehicle.id + '/primary', 'PATCH');
  },
  select: (id) => {
    update('/' + id + '/primary', 'PATCH').catch(report);
  },
  remove: (id) => {
    update('/' + id, 'DELETE').catch(report);
  },
}));
