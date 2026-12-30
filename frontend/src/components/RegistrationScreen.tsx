import type { ReactNode } from 'react';
import { View } from 'react-native';

import { spacing } from '@/theme';
import { Screen } from './Screen';
import { StepProgress } from './StepProgress';

type Props = {
  /** 1-5 */
  step: number;
  stepName: string;
  children: ReactNode;
  footer: ReactNode;
};

/** Shared frame for the 5 "Join as a mechanic" steps: header, step counter and progress bar. */
export function RegistrationScreen({ step, stepName, children, footer }: Props) {
  return (
    <Screen
      headerTitle="Join as a mechanic"
      headerSubtitle={`Step ${step} of 4 · ${stepName}`}
      footer={footer}
    >
      <View style={{ marginBottom: spacing.lg }}>
        <StepProgress step={step} total={4} />
      </View>
      {children}
    </Screen>
  );
}
