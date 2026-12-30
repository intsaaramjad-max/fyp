import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { spacing } from '@/theme';

import { useAction } from '@/hooks/useResource';
import { api } from '@/services/client';
import { AppText } from '@/components/AppText';

export default function AddContactScreen() {
  const router = useRouter();
  const { busy, run } = useAction();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [phone, setPhone] = useState('');

  const valid = name.trim().length >= 2 && phone.replace(/\D/g, '').length >= 10;

  return (
    <Screen
      headerTitle="Add contact"
      footer={
        <Button
          title="Save"
          disabled={!valid}
          loading={busy}
          onPress={() => run(async () => {
            await api('/profile/contacts', 'POST', {
              name: name.trim(), relation: relation.trim() || 'Contact', phone: phone.trim(),
            });
            router.back();
          })}
        />
      }
    >
      <View style={styles.form}>
        <AppText variant="caption">Saved to your account. No message will be sent.</AppText>
        <TextField
          label="Name"
          icon="person-outline"
          placeholder="Ayesha Ali"
          maxLength={80}
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
        />
        <TextField
          label="Relationship"
          icon="heart-outline"
          placeholder="Sister"
          maxLength={40}
          value={relation}
          onChangeText={setRelation}
          autoCapitalize="words"
        />
        <TextField
          label="Phone number"
          icon="call-outline"
          placeholder="+92 3XX XXXXXXX"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: spacing.lg } });
