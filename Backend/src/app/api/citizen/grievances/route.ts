import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { caseView, failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user) return failure('Sign in to view grievances', 401);
  if (user.role !== 'citizen' || !user.phone_hash) return failure('Citizen session required', 403);
  try {
    const rows = await prisma.grievance.findMany({
      where: { phoneHash: user.phone_hash }, orderBy: { submittedAt: 'desc' },
    });
    const grievances = await Promise.all(rows.map(row => caseView(row)));
    return NextResponse.json({ data: { grievances } });
  } catch {
    return failure('Could not load grievances');
  }
}
