import { useState } from 'react';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { List, Status } from '@/components/Live';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAction, useResource } from '@/hooks/useResource';
import { api } from '@/services/client';
import { showAlert } from '@/utils/alert';

const path = '/profile/bank';
type Bank = { bankName: string; holder: string; lastFour: string };
export default function BankDetails() {
  const q = useResource<{ bank: Bank | null }>(path);
  const bank = q.data?.bank;
  const { run, busy } = useAction();
  const [bankName, setBank] = useState('');
  const [holder, setHolder] = useState('');
  const [iban, setIban] = useState('');
  const save = (remove: boolean) => run(async () => {
    await api(path, remove ? 'DELETE' : 'PATCH', remove ? undefined : { bankName, holder, iban });
    setIban('');
    setHolder('');
    setBank('');
    q.refresh();
    showAlert(remove ? 'Bank details removed' : 'Bank details saved');
  });
  return (
    <Screen headerTitle="Bank details">
      <List>
        <Status query={q} />
        {bank && <>
          <AppText raw>{bank.bankName} · {bank.holder} · •••• {bank.lastFour}</AppText>
          <Button title="Remove account" variant="text" loading={busy} onPress={() =>
            showAlert('Remove bank details?', bank.bankName, [
              { text: 'Cancel', style: 'cancel' }, { text: 'Remove', onPress: () => save(true) },
            ])} />
        </>}
        <AppText>Enter only your bank name, account title and IBAN. Never share a PIN or password.</AppText>
        <TextField label="Bank name" value={bankName} onChangeText={setBank} maxLength={80} />
        <TextField label="Account title" value={holder} onChangeText={setHolder} maxLength={100} />
        <TextField label="Pakistani IBAN" value={iban} onChangeText={setIban} autoCapitalize="characters"
          autoCorrect={false} maxLength={30} />
        <Button title={bank ? 'Replace bank details' : 'Save bank details'} loading={busy}
          disabled={iban.replace(/\s/g, '').length !== 24 || holder.trim().length < 2 || bankName.trim().length < 2}
          onPress={() => save(false)} />
      </List>
    </Screen>
  );
}
