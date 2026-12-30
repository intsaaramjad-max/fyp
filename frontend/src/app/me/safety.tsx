import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { locate } from '@/services/location';
import { useResource, useAction } from '@/hooks/useResource';
import { api, report } from '@/services/client';
import { Status } from '@/components/Live';
import type { EmergencyContact } from '@/services/types';
import { showAlert } from '@/utils/alert';

import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { MenuCard, SectionLabel } from '@/components/MenuRow';
import { Screen } from '@/components/Screen';
import { fonts, radius, spacing, useStyles, type Palette } from '@/theme';

/** Screen 70 - Safety: emergency numbers, trusted contacts and phone shortcuts. */
export default function SafetyScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const query = useResource<{ contacts: EmergencyContact[] }>('/profile/contacts');
  const contacts = query.data?.contacts ?? [];
  const { run } = useAction();
  const removeContact = (id: string) => run(async () => {
    await api('/profile/contacts/' + id, 'DELETE');
    query.refresh();
  });

  const alertContact = (contact: EmergencyContact) => run(async () => {
    const point = await locate();
    const message = 'I need roadside help. My location is https://www.google.com/maps/search/?api=1&query=' +
      point.latitude + ',' + point.longitude;
    if (Platform.OS !== 'web') {
      const sms = await import('expo-sms');
      if (await sms.isAvailableAsync()) {
        await sms.sendSMSAsync([contact.phone], message);
        return;
      }
    }
    await Linking.openURL('sms:' + contact.phone + '?body=' + encodeURIComponent(message));
  });

  const confirmRemove = (id: string, name: string) =>
    showAlert('Remove contact?', name, [
      { text: 'Remove', style: 'destructive', onPress: () => removeContact(id) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <Screen headerTitle="Safety & emergency contacts">
      <View style={styles.danger}>
        <AppText variant="heading">In immediate danger?</AppText>
        <View style={styles.sos}>
          <Pressable style={styles.sosButton} onPress={() => Linking.openURL('tel:1122').catch(report)}>
            <Ionicons name="medkit" size={20} color="#FFFFFF" />
            <AppText style={styles.sosText}>Rescue 1122</AppText>
          </Pressable>
          <Pressable style={styles.sosButton} onPress={() => Linking.openURL('tel:15').catch(report)}>
            <Ionicons name="shield" size={20} color="#FFFFFF" />
            <AppText style={styles.sosText}>Police 15</AppText>
          </Pressable>
        </View>
      </View>

      <SectionLabel>EMERGENCY CONTACTS</SectionLabel>
      <Status query={query} />
      <MenuCard>
        {contacts.map((c, i) => (
          <Pressable
            key={c.id}
            onPress={() => Linking.openURL('tel:' + c.phone.replace(/[^+0-9]/g, '')).catch(report)}
            onLongPress={() => confirmRemove(c.id, c.name)}
            style={[styles.contact, i > 0 && styles.border]}
          >
            <Avatar name={c.name} size={40} />
            <View style={styles.flex}>
              <AppText variant="heading">{c.name}</AppText>
              <AppText variant="caption">
                {c.relation} · {c.phone}
              </AppText>
            </View>
          </Pressable>
        ))}
        {query.data && contacts.length === 0 && (
          <AppText variant="caption" style={styles.empty}>
            No contacts yet.
          </AppText>
        )}
      </MenuCard>
      {contacts.map((contact) => (
        <Button key={contact.id} title={'Prepare location SMS for ' + contact.name} variant="text"
          onPress={() => alertContact(contact)} />
      ))}
      {!!contacts.length && <AppText variant="caption">Review and send the location alert in your messaging app.</AppText>}
      <View style={styles.add}>
        <Button
          title="Add contact"
          variant="text"
          icon="person-add-outline"
          onPress={() => router.push('/me/add-contact')}
        />
      </View>

      <AppText variant="caption">
        Contacts are saved to your account. Tap to call, hold to remove.
      </AppText>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, gap: 2 },
    danger: {
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      backgroundColor: colors.warningTint,
    },
    sos: { flexDirection: 'row', gap: spacing.md },
    sosButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 48,
      borderRadius: radius.md,
      backgroundColor: '#C62828',
    },
    sosText: { color: '#FFFFFF', fontFamily: fonts.semibold },
    contact: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12 },
    border: { borderTopWidth: 1, borderTopColor: colors.border },
    empty: { paddingVertical: spacing.lg, textAlign: 'center' },
    add: { marginBottom: spacing.lg },
  });
