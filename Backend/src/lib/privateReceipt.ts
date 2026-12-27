import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT } from 'jose/jwt/sign';
import { jwtVerify } from 'jose/jwt/verify';
import type { NextRequest, NextResponse } from 'next/server';
import { purposeKey } from './dataProtection';

export const receiptCookie = 'loksahay_private_case';
const lifetime = 900;
const audience = 'protected-ticket';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export function issueReceipt() {
  const receipt = randomBytes(32).toString('base64url');
  return { receipt, verifier: digest(receipt) };
}

export function matchesReceipt(secret: string, verifier: string | null) {
  const match = timingSafeEqual(Buffer.from(digest(secret)), Buffer.from(verifier?.length === 64 ? verifier : '0'.repeat(64)));
  return !!verifier && match;
}

export async function grantReceipt(response: NextResponse, id: string, verifier: string) {
  const token = await new SignJWT({ binding: digest(verifier) }).setProtectedHeader({ alg: 'HS256' })
    .setAudience(audience).setSubject(id).setIssuedAt().setExpirationTime(lifetime + 's')
    .sign(purposeKey('RECEIPT'));
  response.cookies.set(receiptCookie, token, {
    path: '/api', httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: lifetime,
  });
}

export async function receiptOwns(request: NextRequest, row: { id: string; protectedFiling: boolean; trackingCodeHash: string | null }) {
  const token = request.cookies.get(receiptCookie)?.value;
  if (!row.protectedFiling || !row.trackingCodeHash || !token) return false;
  try {
    const { payload } = await jwtVerify(token, purposeKey('RECEIPT'), {
      algorithms: ['HS256'], audience, subject: row.id, requiredClaims: ['exp', 'iat'],
    });
    return payload.binding === digest(row.trackingCodeHash);
  } catch { return false; }
}
