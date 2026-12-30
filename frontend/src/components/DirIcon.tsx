import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { useIsRTL } from '@/i18n';

/** An Ionicon that mirrors itself in right-to-left mode. Use it for arrows and chevrons that point "forward" or "back". */
export function DirIcon({ style, ...rest }: ComponentProps<typeof Ionicons>) {
  const rtl = useIsRTL();
  return <Ionicons {...rest} style={[style, rtl && { transform: [{ scaleX: -1 }] }]} />;
}
