import * as Crypto from 'expo-crypto';
import * as SecureStorage from '../../utils/storage';
import {
  generateDeviceSecret,
  generateIdentityKeyPair,
  IdentityKeyPair,
} from './e2e';

const IDENTITY_KEY_PREFIX = 'boundless_identity_keypair_';
const BIOMETRIC_LOCK_KEY = 'boundless_biometric_lock';
const SCREENSHOT_BLOCK_KEY = 'boundless_screenshot_block';
const APP_PIN_HASH_KEY = 'boundless_app_pin_hash';
const APP_PIN_SALT_KEY = 'boundless_app_pin_salt';

const LEGACY_COUPLE_KEY_PREFIX = 'boundless_couple_key_';
const LEGACY_DEVICE_SECRET_KEY = 'boundless_device_secret';

/**
 * Retrieves an existing X25519 identity keypair from hardware-backed
 * SecureStore (Android Keystore / iOS Keychain) or localStorage on web.
 */
export async function getStoredIdentityKeyPair(
  userId: string
): Promise<IdentityKeyPair | null> {
  if (!userId) return null;
  const raw = await SecureStorage.getItemAsync(`${IDENTITY_KEY_PREFIX}${userId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.publicKey && parsed?.secretKey) {
      return parsed as IdentityKeyPair;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Returns the persisted X25519 keypair or generates and seals a fresh one.
 */
export async function getOrCreateIdentityKeyPair(
  userId: string
): Promise<IdentityKeyPair> {
  if (!userId) {
    throw new Error('User ID is required to initialize cryptographic keys.');
  }
  const existing = await getStoredIdentityKeyPair(userId);
  if (existing) return existing;

  const fresh = generateIdentityKeyPair();
  await SecureStorage.setItemAsync(
    `${IDENTITY_KEY_PREFIX}${userId}`,
    JSON.stringify(fresh)
  );
  return fresh;
}

export async function clearIdentityKeyPair(userId: string): Promise<void> {
  if (!userId) return;
  await SecureStorage.deleteItemAsync(`${IDENTITY_KEY_PREFIX}${userId}`);
}

export async function getBiometricLockEnabled(): Promise<boolean> {
  const val = await SecureStorage.getItemAsync(BIOMETRIC_LOCK_KEY);
  return val === 'true';
}

export async function setBiometricLockEnabled(enabled: boolean): Promise<void> {
  await SecureStorage.setItemAsync(
    BIOMETRIC_LOCK_KEY,
    enabled ? 'true' : 'false'
  );
}

export async function getScreenshotBlockEnabled(): Promise<boolean> {
  const val = await SecureStorage.getItemAsync(SCREENSHOT_BLOCK_KEY);
  return val === 'true';
}

export async function setScreenshotBlockEnabled(enabled: boolean): Promise<void> {
  await SecureStorage.setItemAsync(
    SCREENSHOT_BLOCK_KEY,
    enabled ? 'true' : 'false'
  );
}

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const input = `boundless-pin-v1:${salt}:${pin}`;
  try {
    return await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      input
    );
  } catch {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fallback-${(h >>> 0).toString(16)}`;
  }
}

export async function hasAppPin(): Promise<boolean> {
  const hash = await SecureStorage.getItemAsync(APP_PIN_HASH_KEY);
  return Boolean(hash && hash.length > 0);
}

export async function setAppPin(pin: string): Promise<void> {
  const clean = pin.replace(/\D/g, '');
  if (clean.length !== 6) {
    throw new Error('Passcode must be 6 digits.');
  }
  const salt = generateDeviceSecret().slice(0, 24);
  const hash = await hashPinWithSalt(clean, salt);
  await SecureStorage.setItemAsync(APP_PIN_SALT_KEY, salt);
  await SecureStorage.setItemAsync(APP_PIN_HASH_KEY, hash);
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const clean = pin.replace(/\D/g, '');
  const [salt, expectedHash] = await Promise.all([
    SecureStorage.getItemAsync(APP_PIN_SALT_KEY),
    SecureStorage.getItemAsync(APP_PIN_HASH_KEY),
  ]);
  if (!salt || !expectedHash) return false;
  const candidate = await hashPinWithSalt(clean, salt);
  return candidate === expectedHash;
}

export async function clearAppPin(): Promise<void> {
  await Promise.all([
    SecureStorage.deleteItemAsync(APP_PIN_HASH_KEY),
    SecureStorage.deleteItemAsync(APP_PIN_SALT_KEY),
  ]);
}

// Legacy compatibility helpers (migrated from AsyncStorage to SecureStorage)
export async function saveEncryptionKey(
  coupleId: string,
  key: string
): Promise<void> {
  if (!coupleId || !key) {
    throw new Error('Couple ID and encryption key are required.');
  }
  await SecureStorage.setItemAsync(`${LEGACY_COUPLE_KEY_PREFIX}${coupleId}`, key);
}

export async function getEncryptionKey(coupleId: string): Promise<string | null> {
  if (!coupleId) return null;
  return await SecureStorage.getItemAsync(`${LEGACY_COUPLE_KEY_PREFIX}${coupleId}`);
}

export async function clearEncryptionKey(coupleId: string): Promise<void> {
  if (!coupleId) return;
  await SecureStorage.deleteItemAsync(`${LEGACY_COUPLE_KEY_PREFIX}${coupleId}`);
}

export async function hasEncryptionKey(coupleId: string): Promise<boolean> {
  const key = await getEncryptionKey(coupleId);
  return Boolean(key && key.length > 0);
}

export async function getOrCreateDeviceSecret(): Promise<string> {
  let secret = await SecureStorage.getItemAsync(LEGACY_DEVICE_SECRET_KEY);
  if (!secret) {
    secret = generateDeviceSecret();
    await SecureStorage.setItemAsync(LEGACY_DEVICE_SECRET_KEY, secret);
  }
  return secret;
}

export async function clearDeviceSecret(): Promise<void> {
  await SecureStorage.deleteItemAsync(LEGACY_DEVICE_SECRET_KEY);
}
