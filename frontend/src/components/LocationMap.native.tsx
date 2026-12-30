import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { Point } from '@/services/types';
import { radius, useStyles, type Palette } from '@/theme';
import { buildLocationMapHtml, isValidPickedPoint } from './locationMapHtml';

type Props = {
  point?: Point;
  onSelect: (point: Point) => void;
};

export function LocationMap({ point, onSelect }: Props) {
  const styles = useStyles(createStyles);
  const webViewRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  const [html] = useState(() => buildLocationMapHtml(point, true));

  useEffect(() => {
    const payload = JSON.stringify(point ?? null);
    webViewRef.current?.injectJavaScript(
      `window.__rrUpdatePoint && window.__rrUpdatePoint(${payload}); true;`,
    );
  }, [point]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (isValidPickedPoint(data)) {
        onSelect({ latitude: data.latitude, longitude: data.longitude });
      }
    } catch {
      // Ignore malformed messages from WebView.
    }
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={(node) => {
          webViewRef.current = node;
        }}
        source={{ html, baseUrl: 'https://www.openstreetmap.org' }}
        onMessage={handleMessage}
        originWhitelist={['*']}
        allowFileAccess={false}
        sharedCookiesEnabled={false}
        style={styles.webview}
      />
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      minHeight: 240,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    webview: {
      flex: 1,
      backgroundColor: colors.surface,
    },
  });
