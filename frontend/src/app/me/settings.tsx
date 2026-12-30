import { Platform, Linking, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { TextField } from '@/components/TextField';
import { Button } from '@/components/Button';
import { useAction } from '@/hooks/useResource';
import { api } from '@/services/client';
import { applyUser, clear, useSession } from '@/services/session';
import type { User } from '@/services/types';
import { showAlert } from '@/utils/alert';

import { AppText } from '@/components/AppText';
import { MenuCard, MenuRow, SectionLabel } from '@/components/MenuRow';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { useOnboardingStore, type Language } from '@/store/onboardingStore';
import { useSettingsStore, type ThemeMode } from '@/store/settingsStore';
import { spacing } from '@/theme';

const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'اردو' },
] as const;

const MODES = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
] as const;

/** Screen 68 - Settings: language, appearance (light / dark / system) and preferences. All saved on the phone. */
export default function SettingsScreen() {
  const user = useSession((state) => state.user);
  const twoFactor = !!user?.privacySettings?.twoFactorEnabled;
  const { busy, run } = useAction();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const { language, setLanguage } = useOnboardingStore();
  const { themeMode, setThemeMode } = useSettingsStore();

  return (
    <Screen headerTitle="Settings">
      <SectionLabel>LANGUAGE</SectionLabel>
      <MenuCard>
        <View style={styles.block}>
          <AppText variant="heading">App language</AppText>
          <AppText variant="caption">Interface language</AppText>
          <View style={styles.seg}>
            <Segmented options={LANGS} value={language} onChange={(v: Language) => setLanguage(v)} />
          </View>
        </View>
      </MenuCard>

      <SectionLabel>APPEARANCE</SectionLabel>
      <MenuCard>
        <View style={styles.block}>
          <Segmented options={MODES} value={themeMode} onChange={(v: ThemeMode) => setThemeMode(v)} />
          <AppText variant="caption" style={styles.note}>
            Dark mode reduces glare when you’re stranded at night.
          </AppText>
        </View>
      </MenuCard>

      <SectionLabel>ACCOUNT SECURITY</SectionLabel>
      <MenuCard>
        <View style={styles.block}>
          {user?.role !== 'ADMIN' && (user?.phoneVerified || twoFactor) && (
            <>
              <AppText>Two-step login sends an SMS code to {user?.phone} after your password.</AppText>
              <Button
                title={twoFactor ? 'Turn off two-step login' : 'Turn on two-step login'}
                variant="text"
                loading={busy}
                onPress={() =>
                  run(async () => {
                    const result = await api<{ user: User }>('/profile', 'PATCH', {
                      privacySettings: { twoFactorEnabled: !twoFactor },
                    });
                    applyUser(result.user);
                    showAlert(twoFactor ? 'Two-step login disabled' : 'Two-step login enabled');
                  })
                }
              />
            </>
          )}
          <TextField label="Current password" value={currentPassword} onChangeText={setCurrent} secureTextEntry />
          <TextField label="New password" value={newPassword} onChangeText={setNew} secureTextEntry />
          <Button
            title="Change password and sign out"
            disabled={!currentPassword || newPassword.length < 6 || newPassword === currentPassword}
            loading={busy}
            onPress={() =>
              run(async () => {
                await api('/auth/change-password', 'PATCH', { currentPassword, newPassword });
                clear();
                showAlert('Password updated', 'Sign in with your new password.');
              })
            }
          />
        </View>
      </MenuCard>

      <View style={styles.gap} />
      <MenuCard>
        {Platform.OS !== 'web' && (
          <MenuRow
            icon="lock-closed-outline"
            title="Privacy & permissions"
            onPress={() => Linking.openSettings()}
          />
        )}
        <MenuRow
          icon="information-circle-outline"
          title="About"
          subtitle="v1.0.0"
          border
          onPress={() => showAlert('RoadRescue AI', 'Version 1.0.0')}
        />
      </MenuCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 4, paddingVertical: spacing.lg },
  seg: { marginTop: spacing.sm },
  note: { marginTop: spacing.sm },
  gap: { height: spacing.lg },
});
