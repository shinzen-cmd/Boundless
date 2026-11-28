import CryptoJS from 'crypto-js';
import nacl from 'tweetnacl';

let ExpoCrypto: { getRandomBytes?: (byteCount: number) => Uint8Array } | null = null;
try {
  ExpoCrypto = require('expo-crypto');
} catch {
  ExpoCrypto = null;
}

const E2EE_PREFIX = 'e2ee:v1:';
const LINK_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 chars (2^5, zero modulo bias)
const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export interface IdentityKeyPair {
  publicKey: string;
  secretKey: string;
}

/**
 * Cryptographically secure random bytes sourced from native OS CSPRNG
 * (expo-crypto SecureRandom on Android/iOS, WebCrypto on Web/Node).
 */
export function getSecureRandomBytes(length: number): Uint8Array {
  if (length <= 0) return new Uint8Array(0);
  if (ExpoCrypto?.getRandomBytes) {
    try {
      return ExpoCrypto.getRandomBytes(length);
    } catch {
      // Fallback to WebCrypto when running outside React Native runtime
    }
  }
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  throw new Error('No cryptographically secure random source is available.');
}

// Register OS CSPRNG with TweetNaCl for Hermes & mobile environments
nacl.setPRNG((out: Uint8Array, n: number) => {
  const bytes = getSecureRandomBytes(n);
  for (let i = 0; i < n; i++) {
    out[i] = bytes[i];
  }
});

function utf8ToBytes(str: string): Uint8Array {
  const encoded = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

function bytesToUtf8(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(binary));
}

export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    result += BASE64_CHARS[(triplet >> 18) & 63];
    result += BASE64_CHARS[(triplet >> 12) & 63];
    result += hasB1 ? BASE64_CHARS[(triplet >> 6) & 63] : '=';
    result += hasB2 ? BASE64_CHARS[triplet & 63] : '=';
  }
  return result;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[\r\n\s]/g, '');
  if (!clean) return new Uint8Array(0);
  if (clean.length % 4 !== 0) {
    throw new Error('Invalid base64 length.');
  }

  let pad = 0;
  if (clean.endsWith('==')) pad = 2;
  else if (clean.endsWith('=')) pad = 1;

  const byteLength = (clean.length / 4) * 3 - pad;
  const out = new Uint8Array(byteLength);

  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error('Invalid base64 characters.');
    }

    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < byteLength) out[outIdx++] = (triplet >> 16) & 0xff;
    if (outIdx < byteLength) out[outIdx++] = (triplet >> 8) & 0xff;
    if (outIdx < byteLength) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

/**
 * Generates an X25519 (Curve25519) 256-bit identity keypair for ECDH E2EE.
 */
export function generateIdentityKeyPair(): IdentityKeyPair {
  const pair = nacl.box.keyPair();
  return {
    publicKey: bytesToBase64(pair.publicKey),
    secretKey: bytesToBase64(pair.secretKey),
  };
}

/**
 * Derives a 256-bit shared symmetric key using X25519 ECDH (`nacl.box.before`).
 */
export function deriveSharedSecret(
  mySecretKeyB64: string,
  partnerPublicKeyB64: string
): Uint8Array {
  const secret = base64ToBytes(mySecretKeyB64);
  const partnerPub = base64ToBytes(partnerPublicKeyB64);
  if (
    secret.length !== nacl.box.secretKeyLength ||
    partnerPub.length !== nacl.box.publicKeyLength
  ) {
    throw new Error('Invalid X25519 key length.');
  }
  return nacl.box.before(partnerPub, secret);
}

/**
 * Encrypts plaintext with XSalsa20-Poly1305 AEAD and a fresh 24-byte CSPRNG nonce.
 */
export function encryptE2E(plaintext: string, sharedSecret: Uint8Array): string {
  if (!plaintext) return '';
  const nonce = getSecureRandomBytes(nacl.box.nonceLength);
  const msgBytes = utf8ToBytes(plaintext);
  const sealed = nacl.box.after(msgBytes, nonce, sharedSecret);
  return `${E2EE_PREFIX}${bytesToBase64(nonce)}:${bytesToBase64(sealed)}`;
}

export function isEncryptedPayload(value?: string | null): boolean {
  return Boolean(value && value.startsWith(E2EE_PREFIX));
}

/**
 * Verifies Poly1305 tag and decrypts XSalsa20 ciphertext.
 * Returns legacy plaintext untouched if not prefixed with `e2ee:v1:`.
 */
export function decryptE2E(
  payload: string,
  sharedSecret: Uint8Array | null
): string {
  if (!payload) return '';
  if (!isEncryptedPayload(payload)) return payload;
  if (!sharedSecret) {
    return '[Encrypted message — waiting for key exchange]';
  }

  try {
    const body = payload.slice(E2EE_PREFIX.length);
    const sepIdx = body.indexOf(':');
    if (sepIdx <= 0) {
      return '[Encrypted message — malformed payload]';
    }
    const nonce = base64ToBytes(body.slice(0, sepIdx));
    const boxed = base64ToBytes(body.slice(sepIdx + 1));
    if (nonce.length !== nacl.box.nonceLength) {
      return '[Encrypted message — invalid nonce]';
    }

    const opened = nacl.box.open.after(boxed, nonce, sharedSecret);
    if (!opened) {
      return '[Encrypted message — keys do not match]';
    }
    return bytesToUtf8(opened);
  } catch {
    return '[Encrypted message — keys do not match]';
  }
}

/**
 * Computes a deterministic 24-digit Signal-style Safety Number (6 groups of 4)
 * from both partners' public keys for out-of-band fingerprint verification.
 */
export function computeSafetyNumber(
  publicKeyA: string,
  publicKeyB: string
): string {
  const sorted = [publicKeyA.trim(), publicKeyB.trim()].sort();
  const digestHex = CryptoJS.SHA256(`${sorted[0]}:${sorted[1]}`).toString();
  const groups: string[] = [];
  for (let i = 0; i < 6; i++) {
    const chunk = parseInt(digestHex.slice(i * 4, i * 4 + 4), 16) % 10000;
    groups.push(String(chunk).padStart(4, '0'));
  }
  return groups.join(' ');
}

/**
 * Generates an 8-character CSPRNG one-time pairing code formatted `XXXX-XXXX`
 * (~40 bits of entropy, unambiguous alphabet).
 */
export function generateSecureLinkCode(): string {
  const bytes = getSecureRandomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += LINK_ALPHABET.charAt(bytes[i] % LINK_ALPHABET.length);
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeLinkCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashData(data: string): string {
  if (!data) return '';
  return CryptoJS.SHA256(data).toString();
}

// Legacy compatibility exports
export function encrypt(text: string, key: string): string {
  if (!text) return '';
  if (!key) throw new Error('Encryption key is required.');
  return CryptoJS.AES.encrypt(text, key).toString();
}

export function decrypt(ciphertext: string, key: string): string {
  if (!ciphertext) return '';
  if (!key) throw new Error('Decryption key is required.');
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, key);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    return decrypted || ciphertext;
  } catch {
    return ciphertext;
  }
}

export function generateCoupleKey(): string {
  return Array.from(getSecureRandomBytes(32))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const generateLinkCode = generateSecureLinkCode;

export function encryptKeyWithSecret(
  coupleKey: string,
  deviceSecret: string
): string {
  return encrypt(coupleKey, deviceSecret);
}

export function decryptKeyWithSecret(
  encryptedCoupleKey: string,
  deviceSecret: string
): string {
  return decrypt(encryptedCoupleKey, deviceSecret);
}

export function generateDeviceSecret(): string {
  return generateCoupleKey();
}
