import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { getAuthSecret } from './authJwt';

// The existing phoneHash column stores a namespaced, keyed citizen identifier.
export const identitySchema = z.union([
  z.object({ aadhaar: z.string().trim().regex(/^\d{12}$/) }).strict(),
  z.object({ phone: z.string().trim().regex(/^(?:\+?91|0)?[6-9]\d{9}$/) }).strict(),
]).transform(input => {
  const aadhaar = 'aadhaar' in input;
  const digits = aadhaar ? input.aadhaar : input.phone.slice(-10);
  const masked = (aadhaar ? 'XXXX-XXXX-' : 'XXXXXX') + digits.slice(-4);
  const hash = digest((aadhaar ? 'aadhaar:' : 'mobile:') + digits);
  return { hash, masked };
});

export function digest(value: string) {
  return createHmac('sha256', getAuthSecret()).update(value).digest('hex');
}
