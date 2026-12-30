import { applyUser } from '@/services/session';
import type { User } from '@/services/types';
import { api, report } from '@/services/client';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { CITIES } from '@/constants/vehicles';
import { useOnboardingStore } from '@/store/onboardingStore';
import { spacing } from '@/theme';

/** Edit the profile that was created during onboarding. */
export default function EditProfileScreen() {
  const router = useRouter();
  const { profile } = useOnboardingStore();
  const [fullName, setFullName] = useState(profile.fullName);
  const [email] = useState(profile.email);
  const [city, setCity] = useState(profile.city);

  return (
    <Screen
      headerTitle="Edit profile"
      footer={
        <Button
          title="Save"
          disabled={fullName.trim().length < 2}
          onPress={async () => {
            try {
              applyUser(
                (await api<{ user: User }>('/profile', 'PATCH', { fullName: fullName.trim(), city })).user,
              );
            } catch (e) {
              report(e);
              return;
            }

            router.back();
          }}
        />
      }
    >
      <View style={styles.avatar}>
        <Avatar name={fullName || 'A'} size={80} />
      </View>
      <View style={styles.form}>
        <TextField
          label="Full name"
          icon="person-outline"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
        />
        <TextField
          label="Email"
          icon="mail-outline"
          placeholder="name@example.com"
          value={email}
          editable={false}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <SelectField label="City" icon="location-outline" value={city} options={CITIES} onChange={setCity} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', marginBottom: spacing.xl },
  form: { gap: spacing.lg },
});
