import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { getAuthSecret } from './authJwt';

export function purposeKey(purpose: 'DATA' | 'AUDIT' | 'RECEIPT') {
  const key = process.env['LOK_' + purpose + '_KEY'];
  if (key && /^[a-f0-9]{64}$/i.test(key)) return Buffer.from(key, 'hex');
  if (key || process.env.NODE_ENV === 'production') throw new Error('Missing or invalid protection key: ' + purpose);
  // Local demo only. Never reuse JWT key bytes as a cipher or signing key.
  return Buffer.from(hkdfSync('sha256', getAuthSecret(), 'lok-sahay/demo', purpose + '/v1', 32));
}

const prefix = Buffer.from('LSG1');
export function encryptField(value: string | Uint8Array, context: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', purposeKey('DATA'), nonce);
  cipher.setAAD(Buffer.from(context));
  const bytes = Buffer.concat([cipher.update(Buffer.from(value)), cipher.final()]);
  return Buffer.concat([prefix, nonce, cipher.getAuthTag(), bytes]);
}

export function decryptField(value: Uint8Array, context: string) {
  const bytes = Buffer.from(value);
  if (bytes.length < 32 || !bytes.subarray(0, 4).equals(prefix)) throw new Error('Unsealed field');
  const cipher = createDecipheriv('aes-256-gcm', purposeKey('DATA'), bytes.subarray(4, 16));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(bytes.subarray(16, 32));
  return Buffer.concat([cipher.update(bytes.subarray(32)), cipher.final()]);
}

export function encryptText(value: string, context: string) {
  if (!value) return '';
  return 'lsenc:' + encryptField(value, context).toString('base64');
}

export function decryptText(value: unknown, context: string) {
  if (typeof value !== 'string') return '';
  if (!value.startsWith('lsenc:')) return value;
  try {
    return decryptField(Buffer.from(value.slice(6), 'base64'), context).toString('utf8');
  } catch {
    return '[WITHHELD: integrity verification failed]';
  }
}

export function readLandmark(row: { id: string; landmarkEnc: Uint8Array | null }) {
  if (!row.landmarkEnc) return undefined;
  // Do not interpret unreviewed legacy bytes as a displayable address.
  if (!Buffer.from(row.landmarkEnc).subarray(0, 4).equals(prefix)) return undefined;
  return decryptField(row.landmarkEnc, row.id + ':landmark').toString();
}
