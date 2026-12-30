import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing, useStyles, type Palette } from '@/theme';
import { Screen } from './Screen';
import { StepProgress } from './StepProgress';

type Props = {
  /** 1-4 */
  step: number;
  /** Short name of the step, e.g. "Issue". */
  stepName: string;
  children: ReactNode;
  footer: ReactNode;
  onClose?: () => void;
};

/** Shared frame for the 4 "Request help" steps: header, step counter and progress bar. */
export function RequestScreen({ step, stepName, children, footer, onClose }: Props) {
  const styles = useStyles(createStyles);
  return (
    <Screen
      headerTitle="Request help"
      headerSubtitle={`Step ${step} of 4 · ${stepName}`}
      onClose={onClose}
      footer={footer}
    >
      <View style={styles.progress}>
        <StepProgress step={step} />
      </View>
      {children}
    </Screen>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    progress: { marginBottom: spacing.lg },
  });
