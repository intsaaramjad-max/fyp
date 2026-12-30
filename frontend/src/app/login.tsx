import { EmailCode, type EmailProof } from '@/components/EmailCode';
import { showAlert } from '@/utils/alert';
import { api, report } from '@/services/client';
import { establish, verification, setVerification, type Login } from '@/services/session';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { InfoBanner } from '@/components/InfoBanner';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';

import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';

export default function LoginScreen() {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const staff = useLocalSearchParams().staff === '1';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keep, setKeep] = useState(true);
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<'password' | 'login' | 'recovery'>('password');
  const [proof, setProof] = useState<EmailProof>();
  const switchMode = (next: typeof mode) => {
    setMode(next);
    setProof(undefined);
    setPassword('');
  };
  const valid = /\S+@\S+\.\S+/.test(email) && (mode === 'login' || password.length >= 6)
    && (mode === 'password' || proof?.emailCode.length === 6);

  const signIn = async () => {
    setLoading(true);
    try {
      if (mode === 'recovery') {
        await api('/auth/email/verify', 'POST', { ...proof, email, purpose: mode, newPassword: password });
        switchMode('password');
        showAlert('Password updated', 'Sign in with your new password.');
        return;
      }
      const result = mode === 'login'
        ? await api<Login>('/auth/email/verify', 'POST', { ...proof, email, purpose: mode })
        : await api<Login>('/auth/login', 'POST', { email: email.trim(), password });
      Object.assign(verification, { staff, keep, recovery: false, challengeId: '' });
      if ('challengeId' in result) {
        setVerification({ phone: result.phone, challengeId: result.challengeId });
        router.push('/phone?challenge=1');
      } else await establish(result);
    } catch (error) {
      report(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen
      headerTitle=" "
      footer={<Button title={mode === 'recovery' ? 'Reset password' : 'Sign in'} loading={loading} disabled={!valid} onPress={signIn} />}
    >
      <View style={styles.halo}>
        <View style={styles.badge}>
          <Ionicons name="shield-checkmark" size={30} color={colors.text} />
        </View>
      </View>

      <AppText variant="title">{staff ? 'RoadRescue Admin' : 'Welcome back'}</AppText>
      <AppText variant="subtitle" style={styles.sub}>
        {mode === 'password' ? 'Sign in with your email and password.'
          : mode === 'login' ? 'Use the email you verified at signup.' : 'Two-step accounts must use phone recovery.'}
      </AppText>

      <View style={styles.form}>
        <TextField
          label="Email"
          icon="mail-outline"
          placeholder="name@example.com"
          value={email}
          onChangeText={(value) => { setEmail(value); setProof(undefined); }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {mode !== 'password' && (
          <EmailCode key={mode + email} email={email} purpose={mode} proof={proof} change={setProof} />
        )}
        {mode !== 'login' && <View>
          <TextField
            label={mode === 'recovery' ? 'New password' : 'Password'}
            icon="lock-closed-outline"
            placeholder="••••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!show}
            autoCapitalize="none"
          />
          <AppText variant="link" style={styles.show} onPress={() => setShow((v) => !v)}>
            {show ? 'Hide' : 'Show'}
          </AppText>
        </View>}
        {!staff && <>
          <Button variant="text" title={mode === 'password' ? 'Sign in with email code' : 'Use password'}
            onPress={() => switchMode(mode === 'password' ? 'login' : 'password')} />
          {mode !== 'recovery' && <Button variant="text" title="Reset by email" onPress={() => switchMode('recovery')} />}
        </>}

        <View style={styles.row}>
          <View style={styles.keep}>
            <Switch value={keep} onValueChange={setKeep} trackColor={{ true: colors.primary }} />
            <AppText variant="subtitle" style={{ color: colors.text }}>
              Keep me signed in
            </AppText>
          </View>
          <AppText variant="link" onPress={() => router.push('/phone?recover=1')}>
            Forgot password?
          </AppText>
        </View>

        <InfoBanner text="If two-step verification is enabled, we’ll send a code to your phone." />
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    halo: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
      marginBottom: 20,
    },
    badge: {
      width: 60,
      height: 60,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sub: { marginTop: 8, marginBottom: spacing.xl },
    form: { gap: 18 },
    show: { position: 'absolute', end: 16, top: 30, height: 52, lineHeight: 52 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    keep: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  });
