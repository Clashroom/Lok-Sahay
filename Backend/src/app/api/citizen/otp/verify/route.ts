import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../../../lib/db';
import { AUTH_COOKIE_NAME, CITIZEN_AUTH_TOKEN_TTL_SECONDS, createAuthToken } from '../../../../../lib/authJwt';
import { hashOtp, hashPhone, maskPhone, normalizeIndianPhone, verifyDemoOtp } from '../../../../../lib/citizenAuth';

const schema = z.object({ phone: z.string().trim(), otp: z.string().regex(/^\d{6}$/) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Phone and 6-digit OTP are required' } }, { status: 400 });
  }
  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) {
    return NextResponse.json({ error: { code: 'INVALID_PHONE', message: 'Enter a valid Indian mobile number' } }, { status: 400 });
  }

  let valid = false;
  try {
    const citizen = await prisma.citizen.findUnique({ where: { phoneHash: hashPhone(phone) } });
    if (citizen) {
      const challenge = await prisma.citizenOtp.findFirst({
        where: { citizenId: citizen.id, consumed: false, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      });
      if (challenge) {
        valid = challenge.codeHash === hashOtp(parsed.data.otp);
        if (valid) await prisma.citizenOtp.update({ where: { id: challenge.id }, data: { consumed: true } });
      }
    }
  } catch {
    // Database unavailable: use the local demo OTP challenge.
  }
  if (!valid) {
    valid = verifyDemoOtp(phone, parsed.data.otp);
  }

  console.log(`[DEMO OTP VERIFY] ${maskPhone(phone)}: supplied=${parsed.data.otp}, valid=${valid}`);

  if (!valid) {
    return NextResponse.json({ error: { code: 'INVALID_OTP', message: 'OTP is invalid or expired' } }, { status: 401 });
  }

  const token = await createAuthToken({
    id: `CITIZEN-${hashPhone(phone).slice(0, 16).toUpperCase()}`,
    display_name: maskPhone(phone),
    role: 'citizen',
    department_id: '',
    phone_hash: hashPhone(phone),
  }, CITIZEN_AUTH_TOKEN_TTL_SECONDS);
  const response = NextResponse.json({
    data: { user: { id: `CITIZEN-${hashPhone(phone).slice(0, 16).toUpperCase()}`, role: 'citizen', display_name: maskPhone(phone), phone } },
  });
  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: CITIZEN_AUTH_TOKEN_TTL_SECONDS,
  });
  return response;
}
