import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { fonts, radius, spacing, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';
import { DirIcon } from './DirIcon';

type Props = {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  /** Replaces the chevron on the right (a switch, a badge...). */
  right?: ReactNode;
  onPress?: () => void;
  /** Draws a divider above the row (every row except the first in a card). */
  border?: boolean;
  danger?: boolean;
};

/** One row of a settings-style list: icon, title, optional subtitle and a chevron or custom control. */
export function MenuRow({ icon, title, subtitle, right, onPress, border, danger }: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const content = (
    <>
      {icon && (
        <View style={styles.icon}>
          <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.text} />
        </View>
      )}
      <View style={styles.texts}>
        <AppText variant="heading" style={danger && { color: colors.danger }}>
          {title}
        </AppText>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
      </View>
      {right ?? (onPress ? <DirIcon name="chevron-forward" size={18} color={colors.textMuted} /> : null)}
    </>
  );

  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.row, border && styles.border]}>
      {content}
    </Pressable>
  ) : (
    <View style={[styles.row, border && styles.border]}>{content}</View>
  );
}

/** White rounded card that holds a group of MenuRows. */
export function MenuCard({ children }: { children: ReactNode }) {
  const styles = useStyles(createStyles);
  return <View style={styles.card}>{children}</View>;
}

/** Small grey section label above a card ("MY VEHICLES"). */
export function SectionLabel({ children }: { children: string }) {
  const styles = useStyles(createStyles);
  return (
    <AppText variant="caption" style={styles.section}>
      {children}
    </AppText>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.lg,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 14 },
    border: { borderTopWidth: 1, borderTopColor: colors.border },
    icon: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1, gap: 2 },
    section: {
      fontFamily: fonts.semibold,
      letterSpacing: 0.5,
      marginTop: spacing.xl,
      marginBottom: spacing.sm,
    },
  });
