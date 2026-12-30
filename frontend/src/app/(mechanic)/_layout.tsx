import { AppTabs, type TabItem } from '@/components/AppTabs';

const TABS: TabItem[] = [
  { name: 'jobs', title: 'Jobs', icon: 'briefcase-outline', iconActive: 'briefcase' },
  { name: 'earnings', title: 'Earnings', icon: 'wallet-outline', iconActive: 'wallet' },
  { name: 'chats', title: 'Chats', icon: 'chatbubble-ellipses-outline', iconActive: 'chatbubble-ellipses' },
  { name: 'my-profile', title: 'Profile', icon: 'person-outline', iconActive: 'person' },
];

/** The 4 bottom tabs shown to a mechanic. */
export default function MechanicTabsLayout() {
  return <AppTabs items={TABS} />;
}
