import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type IssueId = 'battery' | 'tyre' | 'engine' | 'fuel' | 'locked' | 'towing';

export type Issue = {
  id: IssueId;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

export const ISSUES: readonly Issue[] = [
  {
    id: 'battery',
    title: 'Battery / won’t start',
    icon: 'car-battery',
  },
  {
    id: 'tyre',
    title: 'Flat tyre',
    icon: 'tire',
  },
  {
    id: 'engine',
    title: 'Engine / overheating',
    icon: 'engine-outline',
  },
  {
    id: 'fuel',
    title: 'Out of fuel',
    icon: 'gas-station-outline',
  },
  {
    id: 'locked',
    title: 'Locked out',
    icon: 'key-variant',
  },
  {
    id: 'towing',
    title: 'Accident / towing',
    icon: 'tow-truck',
  },
];

export const getIssue = (id: IssueId | null) => ISSUES.find((i) => i.id === id);
