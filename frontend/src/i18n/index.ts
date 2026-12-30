import { useCallback } from 'react';

import { useOnboardingStore, type Language } from '@/store/onboardingStore';
import { UR, UR_PATTERNS } from './ur';

/** Collapses whitespace the way JSX does, so a multi-line sentence matches its one-line dictionary key. */
const normalise = (s: string) => s.replace(/\s+/g, ' ').trim();

type Compiled = { re: RegExp; template: string };
let compiled: Compiled[] | null = null;

/** "Arriving in {1} min" -> /^Arriving in (.+?) min$/  (built once, on first use). */
function patterns(): Compiled[] {
  if (!compiled) {
    compiled = Object.entries(UR_PATTERNS).map(([key, template]) => {
      const escaped = key
        .split(/\{\d+\}/)
        .map((part) => part.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'))
        .join('(.+?)');
      return { re: new RegExp(`^${escaped}$`), template };
    });
  }
  return compiled;
}

/**
 * English text -> Urdu. The English sentence itself is the key (no key names to remember).
 * Unknown text is returned unchanged, so a missing translation shows English instead of nothing.
 */
export function translate(language: Language, text: string): string {
  if (language !== 'ur') return text;
  const key = normalise(text);
  if (!key) return text;
  const hit = Object.prototype.hasOwnProperty.call(UR, key) ? UR[key] : undefined;
  if (hit) return hit;
  for (const { re, template } of patterns()) {
    const m = key.match(re);
    if (m) return template.replace(/\{(\d)\}/g, (_, i) => translate(language, m[Number(i)]));
  }
  return text;
}

/** `const t = useT(); t('Continue')` - re-renders the screen when the language changes. */
export function useT() {
  const language = useOnboardingStore((s) => s.language);
  return useCallback((text: string) => translate(language, text), [language]);
}

/** true when the app is in Urdu (right-to-left). */
export const useIsRTL = () => useOnboardingStore((s) => s.language === 'ur');
