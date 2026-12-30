import { api } from '@/services/client';
import { useResource, useAction } from '@/hooks/useResource';
import type { Job } from '@/services/types';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { firstName, initials } from '@/utils/format';
import { useT } from '@/i18n';

const TAGS = ['On time', 'Professional', 'Fair price', 'Explained clearly'];

/** Screen 43 - Rate the mechanic, leave a comment. */
export default function RateScreen() {
  const t = useT();
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useResource<{ request: Job }>('/requests/' + id);
  const { busy, run } = useAction();
  const mechanic = { name: data?.request.mechanicName || 'Mechanic' };
  const name = firstName(mechanic.name);

  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');

  const toggleTag = (t: string) =>
    setTags((all) => (all.includes(t) ? all.filter((x) => x !== t) : [...all, t]));

  const finish = () =>
    run(async () => {
      await api('/feedback', 'POST', {
        requestId: id,
        mechanicId: data?.request.mechanicId,
        rating: stars,
        comment: [...tags, comment].filter(Boolean).join(' · '),
      });
      router.back();
    });

  return (
    <Screen
      headerTitle="Rate your experience"
      onClose={() => router.back()}
      footer={
        <>
          <Button title="Submit" loading={busy} disabled={!data || !stars} onPress={finish} />
          <Button title="Skip" variant="text" onPress={() => router.back()} />
        </>
      }
    >
      <View style={styles.center}>
        <View style={styles.avatar}>
          <AppText style={styles.avatarText}>{initials(mechanic.name)}</AppText>
        </View>
        <AppText variant="title" style={styles.title}>
          How was {name}’s service?
        </AppText>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
              hitSlop={4}
              onPress={() => setStars(n)}
            >
              <Ionicons name="star" size={40} color={n <= stars ? colors.primary : colors.starEmpty} />
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.tags}>
        {TAGS.map((t) => (
          <Chip key={t} label={t} selected={tags.includes(t)} onPress={() => toggleTag(t)} />
        ))}
      </View>

      <AppText variant="label" style={styles.label}>
        Comment (optional)
      </AppText>
      <TextInput
        value={comment}
        onChangeText={setComment}
        placeholder={t('Tell others about your experience')}
        placeholderTextColor={colors.textPlaceholder}
        multiline
        style={styles.comment}
      />
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    center: { alignItems: 'center', marginBottom: spacing.xl },
    avatar: {
      width: 96,
      height: 96,
      borderRadius: radius.pill,
      backgroundColor: colors.primaryTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontFamily: fonts.bold, fontSize: 30, color: colors.primaryText },
    title: { fontSize: 22, lineHeight: 28, marginTop: spacing.md, textAlign: 'center' },
    stars: { flexDirection: 'row', gap: 6, marginTop: spacing.md },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    label: { marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.text },
    comment: {
      minHeight: 52,
      paddingHorizontal: spacing.lg,
      paddingVertical: 14,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      fontFamily: fonts.regular,
      fontSize: 16,
      color: colors.text,
    },
  });
