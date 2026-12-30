import { View } from 'react-native';
import { WebView } from 'react-native-webview';

export function MapFrame({ uri }: { uri: string }) {
  return <View style={{height:220}}><WebView source={{ uri }} originWhitelist={['https://www.openstreetmap.org']}
    allowFileAccess={false} sharedCookiesEnabled={false} /></View>;
}
