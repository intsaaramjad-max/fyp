import { AppTabs, type TabItem } from '@/components/AppTabs';

const TABS: TabItem[] = [
  { name: 'home', title: 'Home', icon: 'home-outline', iconActive: 'home' },
  { name: 'activity', title: 'Activity', icon: 'time-outline', iconActive: 'time' },
  { name: 'ai-assist', title: 'AI Assist', icon: 'sparkles-outline', iconActive: 'sparkles' },
  { name: 'account', title: 'Account', icon: 'person-outline', iconActive: 'person' },
];

/** The 4 bottom tabs shown to a driver. */
export default function TabsLayout() {
  return <AppTabs items={TABS} />;
}
