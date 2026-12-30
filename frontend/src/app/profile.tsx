import { api, authorize, report } from '@/services/client';
import { establish, verification, type Session } from '@/services/session';

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { CITIES } from '@/constants/vehicles';
import { useOnboardingStore } from '@/store/onboardingStore';
import { initials } from '@/utils/format';
import { radius, useStyles, type Palette } from '@/theme';

/** Screen 7 - Create profile. */
export default function ProfileScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const saved = useOnboardingStore((s) => s.profile);
  const role = useOnboardingStore((s) => s.role);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [form, setForm] = useState(saved);

  const update = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const next = async () => {
    setBusy(true);
    try {
      const session = await api<Session>('/auth/firebase-register', 'POST', {
        idToken: verification.idToken || 'email-otp',
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password,
        role: role.toUpperCase(),
      });
      authorize(session.token);
      try {
        await api('/profile', 'PATCH', { city: form.city });
        session.user.city = form.city;
      } catch (error) {
        report(error);
      }
      await establish(session, true);

    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      headerTitle="Create profile"
      footer={
        <Button
          title="Continue"
          loading={busy}
          disabled={form.fullName.trim().length < 2 || !form.email.trim() || password.length < 6}
          onPress={next}
        />
      }
    >
      <View style={styles.photoRow}>
        <View style={styles.avatar}>
          <AppText style={styles.avatarText}>{initials(form.fullName)}</AppText>
        </View>
      </View>

      <View style={styles.fields}>
        <TextField
          label="Full name"
          icon="person-outline"
          placeholder="Your full name"
          autoCapitalize="words"
          value={form.fullName}
          onChangeText={update('fullName')}
        />
        <TextField
          label="Email"
          icon="mail-outline"
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={form.email}
          onChangeText={update('email')}
        />
        <View style={styles.selectRow}>
          <SelectField
            label="City"
            icon="location-outline"
            value={form.city}
            options={CITIES}
            onChange={update('city')}
          />
        </View>
        <TextField
          label="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          hint="At least 6 characters"
        />
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { color: colors.primaryText, fontSize: 18 },
    fields: { marginTop: 20, gap: 16 },
    selectRow: { flexDirection: 'row' },
  });
