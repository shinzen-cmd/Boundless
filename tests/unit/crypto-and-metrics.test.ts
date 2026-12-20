import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafetyNumber,
  decryptE2E,
  deriveSharedSecret,
  encryptE2E,
  generateIdentityKeyPair,
  generateSecureLinkCode,
  isEncryptedPayload,
  normalizeLinkCode,
} from '../../lib/encryption/e2e';
import {
  encodeMessagePayload,
  getPlainMessagePreview,
  parseMessagePayload,
} from '../../utils/messagePayload';
import {
  computeCityDistanceKm,
  computeReunionProgress,
  formatDistanceKm,
  getDailyRitualInfo,
  getNextMilestone,
  getPartnerSkyRhythm,
} from '../../utils/coupleMetrics';

describe('lib/encryption/e2e — X25519 + XSalsa20-Poly1305', () => {
  it('completes ECDH key exchange, encrypt/decrypt round-trip, and rejects wrong keys', () => {
    const alice = generateIdentityKeyPair();
    const bob = generateIdentityKeyPair();
    const eve = generateIdentityKeyPair();

    const sharedAB = deriveSharedSecret(alice.secretKey, bob.publicKey);
    const sharedBA = deriveSharedSecret(bob.secretKey, alice.publicKey);
    const sharedEA = deriveSharedSecret(eve.secretKey, alice.publicKey);

    const plaintext = 'Meet me in Lisbon — café by the river at 18:30.';
    const ciphertext = encryptE2E(plaintext, sharedAB);
    assert.equal(isEncryptedPayload(ciphertext), true);
    assert.notEqual(ciphertext, plaintext);

    const decrypted = decryptE2E(ciphertext, sharedBA);
    assert.equal(decrypted, plaintext);

    const wrongKeyResult = decryptE2E(ciphertext, sharedEA);
    assert.match(wrongKeyResult, /message unavailable right now/i);

    const missingKeyResult = decryptE2E(ciphertext, null);
    assert.match(missingKeyResult, /message unavailable right now/i);

    assert.equal(decryptE2E('legacy plaintext note', sharedBA), 'legacy plaintext note');
  });

  it('computes symmetric 24-digit safety numbers and unambiguous pairing codes', () => {
    const alice = generateIdentityKeyPair();
    const bob = generateIdentityKeyPair();

    const fpAB = computeSafetyNumber(alice.publicKey, bob.publicKey);
    const fpBA = computeSafetyNumber(bob.publicKey, alice.publicKey);
    assert.equal(fpAB, fpBA);
    assert.match(fpAB, /^\d{4} \d{4} \d{4} \d{4} \d{4} \d{4}$/);

    const code = generateSecureLinkCode();
    assert.match(code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    assert.equal(normalizeLinkCode(` ${code.toLowerCase()} `), code.replace('-', ''));
  });
});

describe('utils/messagePayload — whisper & reply encoding', () => {
  it('round-trips plain, whisper, and reply+whisper payloads cleanly', () => {
    const plain = encodeMessagePayload({ text: '  Good morning  ' });
    assert.deepEqual(parseMessagePayload(plain), {
      body: 'Good morning',
      isWhisper: false,
      replyTo: null,
    });
    assert.equal(getPlainMessagePreview(plain), 'Good morning');

    const whisper = encodeMessagePayload({ text: 'Secret note', isWhisper: true });
    assert.deepEqual(parseMessagePayload(whisper), {
      body: 'Secret note',
      isWhisper: true,
      replyTo: null,
    });
    assert.equal(getPlainMessagePreview(whisper), 'Whisper message');

    const replyWhisper = encodeMessagePayload({
      text: 'Counting down the days',
      isWhisper: true,
      replyTo: { id: 'm-1', senderName: 'Aria', snippet: 'See you soon' },
    });
    const parsed = parseMessagePayload(replyWhisper);
    assert.equal(parsed.body, 'Counting down the days');
    assert.equal(parsed.isWhisper, true);
    assert.deepEqual(parsed.replyTo, {
      id: 'm-1',
      senderName: 'Aria',
      snippet: 'See you soon',
    });
    assert.equal(getPlainMessagePreview(replyWhisper), 'Whisper message');
  });
});

describe('utils/coupleMetrics — sky rhythm, distance, reunion progress & milestones', () => {
  it('calculates city distance, reunion progress, milestones, and daily ritual prompts', () => {
    const km = computeCityDistanceKm('London', 'New York');
    assert.ok(km !== null && km > 5000 && km < 6000, `Unexpected distance: ${km}`);
    assert.match(formatDistanceKm(km!), /km apart$/);
    assert.equal(computeCityDistanceKm('London', 'London'), null);

    const progress = computeReunionProgress(
      '2026-12-01T00:00:00.000Z',
      '2026-12-31T00:00:00.000Z',
      new Date('2026-12-16T00:00:00.000Z')
    );
    assert.ok(progress !== null);
    assert.equal(progress!.percent, 50);

    const m1 = getNextMilestone(95);
    assert.equal(m1.targetDays, 100);
    assert.equal(m1.daysRemaining, 5);

    const sky = getPartnerSkyRhythm('UTC', new Date('2026-12-20T09:00:00.000Z'));
    assert.equal(sky.label, 'Morning');
    assert.equal(sky.icon, 'sun');

    assert.equal(getDailyRitualInfo(new Date(2026, 11, 20, 8, 30)).key, 'morning');
    assert.equal(getDailyRitualInfo(new Date(2026, 11, 20, 14, 0)).key, 'midday');
    assert.equal(getDailyRitualInfo(new Date(2026, 11, 20, 21, 0)).key, 'night');
  });
});
