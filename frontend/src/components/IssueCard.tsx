import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Issue } from '@/constants/issues';
import { radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';

type Props = { issue: Issue; selected: boolean; onPress: () => void };

/** One tile in the "What's the problem?" grid. */
export function IssueCard({ issue, selected, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.card, selected && styles.cardSelected]}
    >
      <View style={styles.top}>
        <View style={[styles.iconBox, selected && styles.iconBoxSelected]}>
          <MaterialCommunityIcons name={issue.icon} size={22} color={colors.text} />
        </View>
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </View>
      </View>
      <AppText variant="heading" style={styles.title}>
        {issue.title}
      </AppText>
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      flex: 1,
      minHeight: 120,
      justifyContent: 'space-between',
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    cardSelected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
    top: { flexDirection: 'row', justifyContent: 'space-between' },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    iconBoxSelected: { backgroundColor: colors.primary },
    radio: {
      width: 22,
      height: 22,
      borderRadius: radius.pill,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
    title: { fontSize: 16, lineHeight: 21 },
  });
