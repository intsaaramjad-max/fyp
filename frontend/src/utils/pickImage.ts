import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform } from 'react-native';

import { showAlert } from '@/utils/alert';

/**
 * Opens the camera or gallery and resolves with the photo's uri (null if cancelled or denied).
 * `front` selects the selfie camera.
 */
export async function pickImage(source: 'camera' | 'gallery', front = false): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };

  if (source === 'camera' && Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showAlert('Camera access needed', 'Allow camera access in Settings to take this photo.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({
      ...options,
      cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
    });
    return res.canceled ? null : res.assets[0].uri;
  }

  const res = await ImagePicker.launchImageLibraryAsync(options);
  return res.canceled ? null : res.assets[0].uri;
}

/** Asks "Take photo or Choose from gallery?" and resolves with the picked photo uri (or null). */
export function askForPhoto(title: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return pickImage('gallery');
  }

  return new Promise((resolve) => {
    showAlert(
      title,
      undefined,
      [
        { text: 'Take photo', onPress: () => pickImage('camera').then(resolve) },
        { text: 'Choose from gallery', onPress: () => pickImage('gallery').then(resolve) },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
