import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AUTH_COOKIE_NAME, CITIZEN_AUTH_TOKEN_TTL_SECONDS, createAuthToken } from '@/lib/authJwt';
import { digest, identitySchema } from '@/lib/citizenAuth';
import { withTrace } from '@/lib/telemetry/tracing';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: { message: 'Local OTP is disabled' } }, { status: 403 });
  }
  return withTrace('otp-verify', request, null, () => verifyCode(request), Date.now());
}

async function verifyCode(request: Request) {
  const { otp, ...identity } = await request.json().catch(() => null) ?? {};
  const parsed = identitySchema.safeParse(identity);
  if (!parsed.success || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
    return NextResponse.json({ error: { message: 'Identifier and six-digit OTP required' } }, { status: 400 });
  }
  const { hash, masked } = parsed.data;
  try {
    const active = {
      citizen: { phoneHash: hash }, consumed: false,
      expiresAt: { gt: new Date() }, attempts: { lt: 5 },
    };
    // Claim the challenge atomically so simultaneous verifies cannot both succeed.
    const result = await prisma.citizenOtp.updateMany({
      where: { ...active, codeHash: digest(hash + ':' + otp) }, data: { consumed: true },
    });
    if (!result.count) {
      await prisma.citizenOtp.updateMany({ where: active, data: { attempts: { increment: 1 } } });
      return NextResponse.json({ error: { message: 'Invalid or expired OTP' } }, { status: 401 });
    }
    const user = { id: 'CITIZEN-' + hash.slice(0, 16), role: 'citizen' as const,
      display_name: masked, department_id: '' };
    const token = await createAuthToken({ ...user, phone_hash: hash }, CITIZEN_AUTH_TOKEN_TTL_SECONDS);
    const response = NextResponse.json({ data: { user } });
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true, sameSite: 'lax', path: '/', maxAge: CITIZEN_AUTH_TOKEN_TTL_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json({ error: { message: 'Sign-in unavailable' } }, { status: 503 });
  }
}
