import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return failure('Missing attachment ID', 400);
  const file = await prisma.attachment.findUnique({ where: { id } });
  if (!file) return failure('Attachment not found', 404);
  return new NextResponse(Buffer.from(file.content), { headers: {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  } });
}
