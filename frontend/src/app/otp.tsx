import { verification, setVerification, establish, type Session } from '@/services/session';
import { api, report } from '@/services/client';
import { getFirebasePhoneErrorMessage, getVerifiedPhoneIdToken } from '@/services/firebasePhoneAuth';
import { TextField } from '@/components/TextField';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { InfoBanner } from '@/components/InfoBanner';
import { OtpInput } from '@/components/OtpInput';
import { Screen } from '@/components/Screen';

import { useColors, useStyles, type Palette } from '@/theme';

const RESEND_SECONDS = 42;

/** Screen 5 - Verify the 6-digit code. */
export default function OtpScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { email, emailChallengeId, purpose } = useLocalSearchParams<{
    email?: string;
    emailChallengeId?: string;
    purpose?: string;
  }>();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(RESEND_SECONDS);

  const verify = async () => {
    setBusy(true);
    try {
      if (email) {
        if (purpose === 'recovery' || verification.recovery) {
          await api('/auth/email/verify', 'POST', {
            email,
            purpose: 'recovery',
            emailChallengeId,
            emailCode: code,
            newPassword: password,
          });
          setVerification({ recovery: false, idToken: '', confirmation: null });
          router.replace('/login');
          return;
        }
        await api('/otp/verify-otp', 'POST', { email, otp: code });
        setVerification({ idToken: 'email-otp' });
        router.replace('/permissions');
        return;
      }
      if (verification.challengeId) {
        const idToken = await getVerifiedPhoneIdToken(verification.confirmation, code);
        await establish(await api<Session>('/auth/login/verify-phone', 'POST', {
          idToken,
          challengeId: verification.challengeId,
        }));
        return;
      } else if (verification.recovery) {
        await api('/auth/firebase-recover-password', 'POST', { idToken: 'email-otp', newPassword: password });
        router.replace('/login');
      } else {
        setVerification({ idToken: 'email-otp' });
        router.replace('/permissions');
      }
    } catch (e) {
      report(verification.challengeId ? new Error(getFirebasePhoneErrorMessage(e)) : e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (seconds === 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const displayTarget = email || 'your Gmail';
  const timeLabel = `0:${String(seconds).padStart(2, '0')}`;

  return (
    <Screen
      headerTitle="Verification"
      footer={
        <Button
          title="Verify & continue"
          loading={busy}
          disabled={code.length !== 6 || (verification.recovery && password.length < 6)}
          onPress={verify}
        />
      }
    >
      <AppText variant="title" style={styles.title}>
        Enter the 6-digit code
      </AppText>
      <AppText variant="subtitle">
        Sent to {displayTarget}. Wrong email?{' '}
        <AppText variant="subtitle" style={{ color: colors.text }} onPress={() => router.back()}>
          Edit
        </AppText>
      </AppText>

      <View style={styles.otp}>
        <OtpInput value={code} onChange={setCode} />
      </View>

      <View style={styles.resend}>
        <Ionicons name="time-outline" size={18} color={colors.textMuted} />
        {seconds > 0 ? (
          <AppText variant="subtitle">Resend code in {timeLabel}</AppText>
        ) : (
          <AppText variant="link" onPress={() => router.back()}>
            Back to resend code
          </AppText>
        )}
      </View>

      {verification.recovery && (
        <TextField label="New password" secureTextEntry value={password} onChangeText={setPassword} />
      )}
      <InfoBanner text="Never share your verification code." />
    </Screen>
  );
}

const createStyles = (_colors: Palette) =>
  StyleSheet.create({
    title: { marginTop: 16, marginBottom: 8 },
    otp: { marginTop: 28 },
    resend: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 20 },
  });
