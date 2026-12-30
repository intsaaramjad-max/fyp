import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Point } from '@/services/types';
import { radius, useStyles, type Palette } from '@/theme';
import { buildLocationMapHtml, isValidPickedPoint } from './locationMapHtml';

type Props = {
  point?: Point;
  onSelect: (point: Point) => void;
};

export function LocationMap({ point, onSelect }: Props) {
  const styles = useStyles(createStyles);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [html] = useState(() => buildLocationMapHtml(point, false));

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      if (!isValidPickedPoint(event.data)) return;
      onSelect({ latitude: event.data.latitude, longitude: event.data.longitude });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onSelect]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'setPoint', point: point ?? null },
      '*',
    );
  }, [point]);

  return (
    <View style={styles.container}>
      <iframe
        ref={iframeRef}
        title="Pickup location map"
        srcDoc={html}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, display: 'block' }}
        referrerPolicy="no-referrer"
      />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      position: 'relative',
      flex: 1,
      minHeight: 260,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
  });
