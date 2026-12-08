import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '../../../../lib/db';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../../../../lib/authJwt';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Phone sign-in is required' } }, { status: 401 });
  }

  try {
    const user = await verifyAuthToken(token);
    if (user.role !== 'citizen' || !user.phone_hash) {
      return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Citizen session is required' } }, { status: 403 });
    }

    const grievances = await prisma.grievance.findMany({
      where: { phoneHash: user.phone_hash },
      orderBy: { submittedAt: 'desc' },
      select: { id: true, status: true, priority: true, taluka: true, locality: true, submittedAt: true, dueAt: true, categoryId: true },
    });

    return NextResponse.json({ data: { grievances } });
  } catch {
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not load grievances' } }, { status: 503 });
  }
}
