import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../../../../lib/authJwt';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ data: { user: null } });

  try {
    const { phone_hash: _hash, ...user } = await verifyAuthToken(token);
    return NextResponse.json({ data: { user } });
  } catch {
    return NextResponse.json({ data: { user: null } });
  }
}