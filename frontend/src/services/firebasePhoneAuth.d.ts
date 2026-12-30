export function createPhoneRecaptcha(id: string, expired: () => void): { clear: () => void } | null;
export function requestPhoneCode(phone: string, verifier: unknown): Promise<unknown>;
export function getVerifiedPhoneIdToken(confirmation: unknown, code: string): Promise<string>;
export function getFirebasePhoneErrorMessage(error: unknown): string;
