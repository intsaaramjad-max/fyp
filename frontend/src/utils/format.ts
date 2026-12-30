import type { Vehicle } from '@/store/onboardingStore';

/** "Arslan Ali" -> "AA" */
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

/** 75 -> "1:15" */
export const clock = (totalSeconds: number) => {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** { make: 'Honda', model: 'Civic', year: '2019' } -> "Honda Civic 2019" */
export const vehicleTitle = (v: Vehicle) =>
  !v.make ? 'No vehicle selected' : `${v.make} ${v.model} ${v.year}`;

/** -> "LEA-1234 · Petrol · Automatic" */
export const vehicleMeta = (v: Vehicle) => [v.plate, v.fuel, v.transmission].filter(Boolean).join(' · ');

/** "Mike’s Mobile Repair" -> "Mike" */
export const firstName = (name: string) => name.split(' ')[0].replace(/[’']s$/, '');

/** Clock time `addMinutes` after `base` (a timestamp): "14:32". */
export const timeAt = (base: number, addMinutes = 0) =>
  new Date(base + addMinutes * 60000).toTimeString().slice(0, 5);

/** 95 -> "$95.00" */
export const money = (n: number) => `Rs. ${n.toFixed(2)}`;

/** "3520212345671" -> "35202-1234567-1" (Pakistani CNIC layout, filled in as you type). */
export const formatCnic = (digits: string) => {
  const d = digits.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
};

/** Whole-dollar amounts without decimals: 185 -> "$185", 642.5 -> "$642.50". */
export const dollars = (n: number) => (Number.isInteger(n) ? `Rs. ${n}` : `Rs. ${n.toFixed(2)}`);
