import * as Location from 'expo-location';
export async function locate() {
  if (!(await Location.requestForegroundPermissionsAsync()).granted)
    throw new Error('Location access denied. You can enter the address manually.');
  const {
    coords: { latitude, longitude },
  } = await Location.getCurrentPositionAsync({});
  return { latitude, longitude };
}
