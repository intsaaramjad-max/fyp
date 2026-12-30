import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Status } from '@/components/Live';
import { useResource } from '@/hooks/useResource';
import type { User } from '@/services/types';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { useT } from '@/i18n';

type UserKind = 'driver' | 'mechanic';
const KINDS = [
  { value: 'driver', label: 'Drivers' },
  { value: 'mechanic', label: 'Mechanics' },
] as const;

/** Screen 52 - Search drivers and mechanics. */
export default function UsersScreen() {
  const t = useT();
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const result = useResource<{ users: User[] }>('/admin/users');
  const users = (result.data?.users || []).map((u) => ({
    id: u.id,
    name: u.fullName,
    phone: u.phone,
    cnic: u.cnicNumber || '',
    summary: u.email,
    kind: u.role.toLowerCase(),
    status: !u.isActive ? 'Inactive' : u.role === 'MECHANIC' ? u.verificationStatus : 'Active',
  }));
  const [kind, setKind] = useState<UserKind>('driver');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const shown = users.filter(
    (u) =>
      u.kind === kind &&
      (!q ||
        u.name.toLowerCase().includes(q) ||
        u.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ||
        u.cnic.includes(q)),
  );

  return (
    <Screen edges={['top']}>
      <AppText variant="title" style={styles.title}>
        Users
      </AppText>

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Name, phone or CNIC')}
          placeholderTextColor={colors.textPlaceholder}
          style={styles.input}
          autoCorrect={false}
        />
      </View>

      <Segmented options={KINDS} value={kind} onChange={setKind} />

      <View style={styles.list}>
        <Status query={result} />
        {shown.length === 0 && (
          <AppText variant="caption" style={styles.empty}>
            No users match “{query}”.
          </AppText>
        )}
        {shown.map((u) => (
          <Pressable
            key={u.id}
            onPress={() => router.push({ pathname: '/admin/user', params: { id: u.id } })}
            style={styles.card}
          >
            <Avatar name={u.name} />
            <View style={styles.flex}>
              <AppText variant="heading">{u.name}</AppText>
              <AppText variant="caption">{u.summary}</AppText>
            </View>
            <Badge label={u.status} tone={u.status === 'Inactive' ? 'danger' : 'neutral'} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, gap: 2 },
    title: { marginBottom: spacing.lg },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      height: 48,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginBottom: spacing.md,
    },
    input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.text, padding: 0 },
    list: { gap: spacing.md, marginTop: spacing.lg },
    empty: { textAlign: 'center', paddingVertical: spacing.xl },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
  });
