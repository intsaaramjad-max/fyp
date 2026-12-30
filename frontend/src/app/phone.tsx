import { useEffect, useRef, useState } from 'react';
import {
  createPhoneRecaptcha,
  getFirebasePhoneErrorMessage,
  requestPhoneCode,
} from '@/services/firebasePhoneAuth';
import { verification, setVerification } from '@/services/session';
import { api, report } from '@/services/client';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useColors, useStyles, type Palette } from '@/theme';

const isValidGmail = (value: string) => /^[^\s@]+@gmail\.com$/i.test(value.trim());

/** Screen 4 - Enter Gmail address. */
export default function PhoneScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { challenge, recover } = useLocalSearchParams();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const verifier = useRef<ReturnType<typeof createPhoneRecaptcha>>(null);
  useEffect(() => () => verifier.current?.clear(), []);

  const trimmedEmail = email.trim().toLowerCase();

  const send = async () => {
    setBusy(true);
    try {
      if (challenge) {
        verifier.current?.clear();
        verifier.current = createPhoneRecaptcha('sms-check', () => setBusy(false));
        setVerification({
          confirmation: await requestPhoneCode(verification.phone, verifier.current),
        });
        router.push('/otp');
        return;
      }
      if (recover) {
        const result = await api<{ emailChallengeId: string }>('/auth/email/send', 'POST', {
          email: trimmedEmail,
          purpose: 'recovery',
        });
        setVerification({ recovery: true, idToken: '' });
        router.push({
          pathname: '/otp',
          params: { email: trimmedEmail, emailChallengeId: result.emailChallengeId, purpose: 'recovery' },
        });
        return;
      }
      if (!challenge)
        Object.assign(verification, {
          phone: '',
          challengeId: '',
          staff: false,
          keep: true,
          recovery: false,
          idToken: '',
        });
      await api('/otp/send-otp', 'POST', { email: trimmedEmail });
      setVerification({ confirmation: null });
      router.push({ pathname: '/otp', params: { email: trimmedEmail } });
    } catch (e) {
      report(challenge ? new Error(getFirebasePhoneErrorMessage(e)) : e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      headerTitle={recover ? 'Reset password' : challenge ? 'Confirm login' : 'Sign up'}
      footer={
        <Button
          title="Send code"
          loading={busy}
          disabled={challenge ? !verification.phone : !isValidGmail(trimmedEmail)}
          onPress={send}
        />
      }
    >
      <AppText variant="title" style={styles.title}>
        {challenge ? 'Verify your phone number' : 'What’s your Gmail?'}
      </AppText>
      <AppText variant="subtitle">
        {challenge ? 'We’ll text a 6-digit code to the phone on your account.' : 'We’ll email you a 6-digit code to verify it’s you.'}
      </AppText>

      <View style={styles.field}>
        {challenge ? (
          <View style={styles.phone}>
            <Ionicons name="phone-portrait-outline" size={20} color={colors.textMuted} />
            <AppText>{verification.phone}</AppText>
          </View>
        ) : (
          <TextField
            label="Gmail address"
            icon="mail-outline"
            placeholder="name@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            value={email}
            onChangeText={setEmail}
          />
        )}
      </View>

      <AppText variant="caption" style={styles.terms}>
        {challenge ? 'A second verification step is required for this account.' : 'Enter your Gmail address (e.g. name@gmail.com).'}
      </AppText>
    </Screen>
  );
}

const createStyles = (_colors: Palette) =>
  StyleSheet.create({
    title: { marginTop: 16, marginBottom: 8 },
    field: { marginTop: 28 },
    phone: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
    terms: { marginTop: 20 },
  });
