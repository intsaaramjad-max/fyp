import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing, useColors, useStyles, type Palette } from '@/theme';
import { AppText } from './AppText';
import { DirIcon } from '@/components/DirIcon';

type Props = {
  children: ReactNode;
  /** Small title shown next to the back arrow. No title = no header bar. */
  headerTitle?: string;
  headerSubtitle?: string;
  /** If given, the header shows an X (close) instead of a back arrow. */
  onClose?: () => void;
  /** Replaces what the back arrow does (the arrow icon stays). */
  onBack?: () => void;
  /** Optional element on the right side of the header (e.g. a menu icon). */
  headerRight?: ReactNode;
  /** Pinned to the bottom of the screen (buttons). */
  footer?: ReactNode;
  /** Vertically centre the content (used by the final "all set" screen). */
  centered?: boolean;
  /** Set to false for full-bleed layouts (maps). The body then fills the space without scrolling or padding. */
  scroll?: boolean;
  /** Which screen edges get safe-area padding. Tab screens use ['top'] because the tab bar handles the bottom. */
  edges?: Edge[];
};

/**
 * Standard page wrapper: safe area + optional header + scrolling body + pinned footer.
 * Every screen uses it so spacing and background are always the same.
 */
export function Screen({
  children,
  headerTitle,
  headerSubtitle,
  onClose,
  onBack,
  headerRight,
  footer,
  centered,
  scroll = true,
  edges = ['top', 'bottom'],
}: Props) {
  const colors = useColors();
  const styles = useStyles(createStyles);
  const router = useRouter();

  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {headerTitle && (
          <View style={styles.header}>
            <Pressable
              accessibilityLabel={onClose ? 'Close' : 'Go back'}
              hitSlop={12}
              onPress={onClose ?? onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
              style={styles.back}
            >
              <DirIcon name={onClose ? 'close' : 'arrow-back'} size={22} color={colors.text} />
            </Pressable>
            <View style={styles.flex}>
              <AppText variant="heading">{headerTitle}</AppText>
              {headerSubtitle && <AppText variant="caption">{headerSubtitle}</AppText>}
            </View>
            {headerRight}
          </View>
        )}

        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.content, centered && styles.centered]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={styles.flex}>{children}</View>
        )}

        {footer && <View style={styles.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    back: { width: 24, alignItems: 'center' },
    content: {
      flexGrow: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
    },
    centered: { justifyContent: 'center' },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.lg,
      gap: spacing.sm,
    },
  });
