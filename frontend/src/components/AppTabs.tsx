import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useT } from '@/i18n';
import { StyleSheet, View } from 'react-native';

import { fonts, radius, useColors, useStyles, type Palette } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export type TabItem = { name: string; title: string; icon: IconName; iconActive: IconName };

/** Icon with an orange pill behind it when the tab is active. */
function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.pill, focused && styles.pillActive]}>
      <Ionicons name={name} size={22} color={focused ? colors.primaryText : colors.textMuted} />
    </View>
  );
}

/** The bottom tab bar, shared by the driver app and the mechanic app. Each passes its own list of tabs. */
export function AppTabs({ items }: { items: TabItem[] }) {
  const t = useT();
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 68,
          paddingTop: 6,
        },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {items.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.title),
            tabBarIcon: ({ focused }) => (
              <TabIcon name={focused ? tab.iconActive : tab.icon} focused={focused} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    pill: {
      width: 56,
      height: 32,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillActive: { backgroundColor: colors.tabActive },
  });
