import { AppTabs, type TabItem } from '@/components/AppTabs';

const TABS: TabItem[] = [
  { name: 'overview', title: 'Overview', icon: 'grid-outline', iconActive: 'grid' },
  { name: 'requests', title: 'Requests', icon: 'list-outline', iconActive: 'list' },
  { name: 'users', title: 'Users', icon: 'people-outline', iconActive: 'people' },
  { name: 'settings', title: 'Settings', icon: 'settings-outline', iconActive: 'settings' },
];

/** The 4 bottom tabs of the admin console. */
export default function AdminTabsLayout() {
  return <AppTabs items={TABS} />;
}
