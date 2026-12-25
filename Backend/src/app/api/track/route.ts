import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { caseView, failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim().toUpperCase();
  if (!id) return failure('Ticket ID required', 400);
  try {
    const row = await prisma.grievance.findUnique({ where: { id } });
    if (!row) return failure('Grievance not found', 404);
    const user = await session(request);
    const owner = !!row.phoneHash && user?.role === 'citizen' && user.phone_hash === row.phoneHash;
    return NextResponse.json({ data: { grievance: await caseView(row, owner), owner } });
  } catch {
    return failure('Tracker unavailable');
  }
}
