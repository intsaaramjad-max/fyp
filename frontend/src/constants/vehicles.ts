/** Static lists that fill the dropdowns on the "Add vehicle" and "Create profile" screens. */

export const CITIES = [
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
] as const;

export const MAKES = {
  car: {
    Honda: ['Civic', 'City', 'BR-V', 'HR-V'],
    Toyota: ['Corolla', 'Yaris', 'Fortuner', 'Hilux'],
    Suzuki: ['Alto', 'Cultus', 'Mehran', 'Swift', 'Wagon R'],
    Hyundai: ['Tucson', 'Elantra', 'Sonata', 'Ioniq 5'],
    KIA: ['Sportage', 'Picanto', 'Stonic'],
  },
  bike: {
    Honda: ['CG-125', 'CD-70', 'CB-150F'],
    Yamaha: ['YBR-125', 'YBZ-125'],
    Suzuki: ['GS-150', 'GD-110'],
    United: ['US-70', 'US-125'],
  },
} as const;

const THIS_YEAR = new Date().getFullYear();
export const YEARS = Array.from({ length: 30 }, (_, i) => String(THIS_YEAR - i));
