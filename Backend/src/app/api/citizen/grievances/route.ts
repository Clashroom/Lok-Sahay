import { grievanceRevision } from '@/lib/grievanceRevision';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { caseView, failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user) return failure('Sign in to view grievances', 401);
  if (user.role !== 'citizen' || !user.phone_hash) return failure('Citizen session required', 403);
  try {
    const citizen = await prisma.citizen.findUnique({
      where: { phoneHash: user.phone_hash }, select: { id: true },
    });
    const where = {
      protectedFiling: false,
      OR: [
        ...(citizen ? [{ citizenId: citizen.id }] : []),
        { phoneHash: user.phone_hash },
      ],
    };
    if (request.nextUrl.searchParams.has('revision')) return await grievanceRevision(where);
    const rows = await prisma.grievance.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
    });
    const grievances = await Promise.all(rows.map(row => caseView(row)));
    return NextResponse.json({ data: { grievances } });
  } catch {
    return failure('Could not load grievances');
  }
}
