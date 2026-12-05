import { createHash, randomInt } from 'crypto';

const otpMemory = new Map<string, { codeHash: string; expiresAt: number }>();

export function normalizeIndianPhone(phone: string): string | null {
  const digits = phone.replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('91') && digits.length === 12
    ? digits.slice(2)
    : digits.startsWith('0') && digits.length === 11
      ? digits.slice(1)
      : digits;
  return /^[6-9]\d{9}$/.test(normalized) ? normalized : null;
}

export function hashPhone(phone: string): string {
  return createHash('sha256').update(`lok-sahay-phone:${phone}`).digest('hex');
}

export function hashOtp(code: string): string {
  return createHash('sha256').update(`lok-sahay-otp:${code}`).digest('hex');
}

export function createDemoOtp(phone: string): string {
  const code = String(randomInt(100000, 999999));
  otpMemory.set(phone, { codeHash: hashOtp(code), expiresAt: Date.now() + 5 * 60 * 1000 });
  return code;
}

export function verifyDemoOtp(phone: string, code: string): boolean {
  const challenge = otpMemory.get(phone);
  if (!challenge || challenge.expiresAt < Date.now()) {
    otpMemory.delete(phone);
    return false;
  }
  const valid = challenge.codeHash === hashOtp(code);
  if (valid) otpMemory.delete(phone);
  return valid;
}

export function maskPhone(phone: string): string {
  return `XXXXXX${phone.slice(-4)}`;
}
