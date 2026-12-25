import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  if ((await session(request))?.role !== 'admin') return failure('Admin session required', 403);
  const data = await prisma.callback.findMany({ orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ data });
}
