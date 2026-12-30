import { StyleSheet, Text, type TextProps } from 'react-native';

import { fonts, useStyles, type Palette } from '@/theme';
import { translate } from '@/i18n';
import { useOnboardingStore } from '@/store/onboardingStore';

type Variant = 'title' | 'heading' | 'subtitle' | 'body' | 'label' | 'caption' | 'link';

type Props = TextProps & {
  variant?: Variant;
  /** Show the text exactly as written (no translation). */ raw?: boolean;
};

/** Inter has no Urdu letters, so in Urdu every weight maps to the matching Noto Naskh Arabic weight. */
const URDU_FONT: Record<string, string> = {
  [fonts.regular]: 'NotoNaskhArabic_400Regular',
  [fonts.medium]: 'NotoNaskhArabic_500Medium',
  [fonts.semibold]: 'NotoNaskhArabic_600SemiBold',
  [fonts.bold]: 'NotoNaskhArabic_700Bold',
};

/**
 * The only text component used in the app, so fonts and sizes stay consistent.
 * It also translates: plain-text children are looked up in the Urdu dictionary when the app language is Urdu.
 */
export function AppText({ variant = 'body', style, children, raw, ...rest }: Props) {
  const styles = useStyles(createStyles);
  const urdu = useOnboardingStore((s) => s.language === 'ur');

  let content = children;
  if (urdu && !raw) {
    if (typeof children === 'string') content = translate('ur', children);
    // "Step {n} of 4" style text arrives as several pieces; join them if they are all plain text/numbers.
    else if (Array.isArray(children) && children.every((c) => typeof c === 'string' || typeof c === 'number'))
      content = translate('ur', children.join(''));
  }

  const merged = StyleSheet.flatten([styles[variant], style]);
  const finalStyle =
    urdu && !raw && merged?.fontFamily && URDU_FONT[merged.fontFamily]
      ? {
          ...merged,
          fontFamily: URDU_FONT[merged.fontFamily],
          lineHeight: merged.lineHeight ? merged.lineHeight * 1.2 : undefined,
        }
      : merged;

  return (
    <Text style={finalStyle} {...rest}>
      {content}
    </Text>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 32, color: colors.text },
    heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: colors.text },
    subtitle: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.textMuted },
    body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.text },
    label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
    caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.textMuted },
    link: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.primaryText },
  });
