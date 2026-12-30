import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemeMode = 'system' | 'light' | 'dark';

type State = {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
};

/** Makes the whole phone UI (alerts, status bar, `useColorScheme`) follow the chosen mode. 'unspecified' = follow the phone. */
const applyMode = (mode: ThemeMode) => {
  try {
    Appearance.setColorScheme?.(mode === 'system' ? 'unspecified' : mode);
  } catch {
    // Web or older platforms may not support Appearance.setColorScheme; useScheme reads themeMode directly.
  }
};

/**
 * App preferences that must survive closing the app (saved on the phone with AsyncStorage).
 * Think of it as localStorage + a Redux slice.
 */
export const useSettingsStore = create<State>()(
  persist(
    (set) => ({
      themeMode: 'system',
      setThemeMode: (themeMode) => {
        applyMode(themeMode);
        set({ themeMode });
      },
    }),
    {
      name: 'roadrescue-settings',
      storage: createJSONStorage(() => AsyncStorage),
      // Re-apply the saved theme as soon as it has been read from the phone.
      onRehydrateStorage: () => (state) => {
        if (state) applyMode(state.themeMode);
      },
    },
  ),
);
