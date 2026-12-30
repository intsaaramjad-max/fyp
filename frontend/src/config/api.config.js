import { Platform } from 'react-native';

const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
const local = configured || 'http://localhost:5000/api';

export const API_URL = Platform.OS === 'android' && __DEV__
  ? local.replace(/^http:\/\/(localhost|127\.0\.0\.1)(?=:|\/)/, 'http://10.0.2.2')
  : local;
