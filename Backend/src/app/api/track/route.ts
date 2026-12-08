import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '../../../lib/db';

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim().toUpperCase();
  if (!id) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Ticket ID is required' } }, { status: 400 });
  }

  try {
    const grievance = await prisma.grievance.findUnique({
      where: { id },
      select: { id: true, status: true, priority: true, taluka: true, locality: true, submittedAt: true, dueAt: true, categoryId: true, identityHiding: true, sensitive: true },
    });
    if (!grievance) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Grievance not found' } }, { status: 404 });
    }

    return NextResponse.json({ data: { grievance } });
  } catch {
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Tracker is unavailable' } }, { status: 503 });
  }
}
