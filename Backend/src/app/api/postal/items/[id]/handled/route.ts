import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, recordEvent, session } from '@/lib/portal';
import { purgeHandledNonComplaint } from '@/lib/postalFiling';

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
  if (item.status !== 'NOT_A_COMPLAINT') {
    return failure('Only non-complaint mail items can be marked handled here.', 409);
  }

  await prisma.$transaction(async tx => {
    await tx.postalMailItem.update({
      where: { id: item.id },
      data: {
        status: 'HANDLED_MANUALLY',
        handledAt: new Date(),
        handledById: user.id,
      },
    });
    await recordEvent(
      tx,
      user.id,
      user.role,
      'POSTAL_MARK_HANDLED',
      item.id,
      `Non-complaint mail ${item.slipCode} marked handled; scan images purged.`,
      'system',
    );
  });

  await purgeHandledNonComplaint(item.id);
  return NextResponse.json({ data: { id: item.id, status: 'HANDLED_MANUALLY', imagesPurged: true } });
}
