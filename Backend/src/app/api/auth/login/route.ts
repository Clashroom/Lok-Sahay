import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  AUTH_COOKIE_NAME,
  AUTH_TOKEN_TTL_SECONDS,
  authenticateDemoAccount,
  createAuthToken,
} from '../../../../lib/auth';

const loginSchema = z.object({
  officerId: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' } },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Officer ID and password are required' } },
      { status: 400 },
    );
  }

  let user;
  try {
    user = await authenticateDemoAccount(parsed.data.officerId, parsed.data.password);
  } catch {
    return NextResponse.json(
      { error: { code: 'DATABASE_UNAVAILABLE', message: 'Database authentication is unavailable' } },
      { status: 503 },
    );
  }
  if (!user) {
    return NextResponse.json(
      { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid demo credentials' } },
      { status: 401 },
    );
  }

  try {
    const token = await createAuthToken(user);
    const response = NextResponse.json({ data: { user } });
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: AUTH_TOKEN_TTL_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: { code: 'AUTH_UNAVAILABLE', message: 'Authentication is not configured' } },
      { status: 503 },
    );
  }
}