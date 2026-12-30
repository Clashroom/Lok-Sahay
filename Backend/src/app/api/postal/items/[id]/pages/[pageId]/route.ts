import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptField } from '@/lib/dataProtection';
import { failure, session } from '@/lib/portal';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; pageId: string }> },
) {
  const user = await session(request);
  if (!user || (user.role !== 'postal_desk' && user.role !== 'admin')) {
    return failure('Authorized inward mail session required', 403);
  }
  const { id, pageId } = await context.params;
  const page = await prisma.postalMailPage.findFirst({
    where: {
      id: pageId,
      mailItemId: id,
      ...(user.role === 'postal_desk' ? { mailItem: { uploadedById: user.id } } : {}),
    },
  });
  if (!page) return failure('Scan page not found or already purged.', 404);

  const bytes = decryptField(page.contentEnc, `${id}:page:${page.id}`);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': page.mimeType,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
