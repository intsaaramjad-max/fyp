import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { api, authorize, report } from './client';
import type { User } from './types';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useMechanicStore } from '@/store/mechanicStore';
import { useRequestStore } from '@/store/requestStore';
import { useAiStore } from '@/store/aiStore';
import { syncVehicles } from '@/store/vehiclesStore';

export const useSession = create<{ user?: User; ready: boolean; addVehicle?: boolean }>(() => ({ ready: false }));
export type Session = { user: User; token: string };
export type Login = Session | { requiresPhoneVerification: true; phone: string; challengeId: string };
const emptyVerification = {
  idToken: '',
  phone: '',
  challengeId: '',
  keep: true,
  staff: false,
  recovery: false,
  confirmation: null as unknown,
};
export const verification = { ...emptyVerification };
export function setVerification(values: Partial<typeof verification>) {
  Object.assign(verification, values);
}
const key = 'rr.session';
async function remember(token: string) {
  if (Platform.OS === 'web') {
    if (token) sessionStorage.setItem(key, token);
    else sessionStorage.removeItem(key);
  } else if (token) await SecureStore.setItemAsync(key, token);
  else await SecureStore.deleteItemAsync(key);
}
export function clear() {
  authorize('');
  useSession.setState({ user: undefined, ready: true, addVehicle: false });
  setVerification(emptyVerification);
  useMechanicStore.setState(useMechanicStore.getInitialState());
  useRequestStore.setState(useRequestStore.getInitialState());
  useAiStore.setState(useAiStore.getInitialState());
  useOnboardingStore.setState({
    ...useOnboardingStore.getInitialState(),
    language: useOnboardingStore.getState().language,
  });
  syncVehicles([]);
  remember('').catch(report);
}
export async function logout() {
  try {
    await api('/auth/logout', 'POST');
  } catch (error) {
    report(error);
  } finally {
    clear();
  }
}
export function applyUser(user: User) {
  useOnboardingStore.setState({
    role: user.role === 'MECHANIC' ? 'mechanic' : 'driver',
    phone: user.phone?.replace(/^\+92/, '') || '',
    profile: { fullName: user.fullName, email: user.email, city: user.city || '', emergencyContact: '' },
  });
  syncVehicles(user.vehicles || []);
  if (user.role === 'MECHANIC') {
    try {
      const skills = JSON.parse(user.specialization || '{}');
      if (Array.isArray(skills.types) && Array.isArray(skills.fuels) && Array.isArray(skills.gears)) {
        const { types, fuels, gears, tow, radiusKm } = skills;
        useMechanicStore.setState({ types, fuels, gears, tow: !!tow, radiusKm: Number(radiusKm) || 10 });
      }
    } catch {
      /* Older accounts have a text specialization. */
    }
    useMechanicStore.setState({
      name: user.fullName,
      city: user.city || '',
      workshop: user.workshopName || '',
      cnic: user.cnicNumber || '',
      services: user.servicesOffered?.filter((s) => s.enabled).map((s) => s.id) || [],
    });
  }
  useSession.setState({ user, ready: true });
}
export async function establish({ token, user }: Session, registration = false) {
  if (verification.staff !== (user.role === 'ADMIN'))
    throw new Error('Use the correct sign-in for this account.');
  await remember(verification.keep ? token : '');
  authorize(token, clear);
  setVerification(emptyVerification);
  useSession.setState({ addVehicle: registration && user.role === 'DRIVER' });
  applyUser(user);
}
export async function restore() {
  try {
    const token = Platform.OS === 'web' ? sessionStorage.getItem(key) : await SecureStore.getItemAsync(key);
    if (token) {
      authorize(token, clear);
      applyUser((await api<{ user: User }>('/auth/me')).user);
    }
  } catch (error) {
    authorize('');
    report(error);
  } finally {
    useSession.setState({ ready: true });
  }
}
export function landing(user?: User) {
  if (!user) return '/language';
  if (user.role === 'ADMIN') return '/overview';
  if (user.role === 'DRIVER') return useSession.getState().addVehicle ? '/vehicle' : '/home';
  if (user.verificationStatus === 'APPROVED') return '/jobs';
  return user.documents?.cnicFront || user.documents?.uploadedAt ? '/mechanic/review' : '/mechanic/intro';
}
