import { useEffect, useState } from 'react';
import { api } from '@/services/client';
import { verification } from '@/services/session';
import { useAction } from '@/hooks/useResource';
import { TextField } from './TextField';
import { Button } from './Button';
import { AppText } from './AppText';

export type EmailProof = { emailChallengeId: string; emailCode: string };

export function EmailCode({ email, purpose, proof, change }: {
  email: string;
  purpose: 'signup' | 'login' | 'recovery';
  proof?: EmailProof;
  change: (value?: EmailProof) => void;
}) {
  const { busy, run } = useAction();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds < 1) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const send = () => run(async () => {
    const result = await api<{ emailChallengeId: string; resendAfter: number }>('/auth/email/send', 'POST', {
      email: email.trim(), purpose, idToken: purpose === 'signup' ? verification.idToken : undefined,
    });
    change({ emailChallengeId: result.emailChallengeId, emailCode: '' });
    setSeconds(result.resendAfter);
  });
  return (
    <>
      <Button title={proof ? 'Resend email code' : 'Send email code'} variant="text"
        loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim()) || seconds > 0} onPress={send} />
      {proof && (
        <>
          <AppText variant="caption">Check your inbox and spam folder. The code expires in five minutes.</AppText>
          {seconds > 0 && <AppText variant="caption">Resend code in {seconds}s</AppText>}
          <TextField label="Email verification code" keyboardType="number-pad" maxLength={6}
            value={proof.emailCode} autoComplete="one-time-code" editable={!busy}
            onChangeText={(value) => change({ ...proof, emailCode: value.replace(/\D/g, '').slice(0, 6) })} />
        </>
      )}
    </>
  );
}
