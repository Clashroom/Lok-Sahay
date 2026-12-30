import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { kickPostalWorker } from '@/lib/postalWorker';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await session(request);
  if (!user || (user.role !== 'postal_desk' && user.role !== 'admin')) {
    return failure('Authorized inward mail session required', 403);
  }
  const { id } = await context.params;
  const item = await prisma.postalMailItem.findFirst({
    where: {
      id,
      ...(user.role === 'postal_desk' ? { uploadedById: user.id } : {}),
    },
  });
  if (!item) return failure('Mail item not found.', 404);
  if (!['FAILED', 'PAUSED_PRIVACY'].includes(item.status)) {
    return failure('Only failed or paused items can be retried.', 409);
  }

  const nextStatus = item.ocrTextEnc ? 'PARSING' : 'QUEUED_OCR';
  await prisma.postalMailItem.update({
    where: { id: item.id },
    data: {
      status: nextStatus,
      retryCount: 0,
      errorCode: null,
      errorMessage: null,
      nextAttemptAt: new Date(),
    },
  });

  kickPostalWorker();
  return NextResponse.json({ data: { id: item.id, status: nextStatus } });
}
