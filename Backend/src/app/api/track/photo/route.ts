import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptField } from '@/lib/dataProtection';
import { failure, session } from '@/lib/portal';
import { receiptOwns } from '@/lib/privateReceipt';
import { readAttachmentBlob } from '@/lib/attachmentStorage';

const imageContentTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user) return failure('Owner session required', 403);
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return failure('Missing photo ID', 400);

  const file = await prisma.attachment.findUnique({
    where: { id },
    include: {
      grievance: {
        select: {
          id: true,
          status: true,
          phoneHash: true,
          protectedFiling: true,
          trackingCodeHash: true,
        },
      },
    },
  });
  if (!file) return failure('Resolution photo not found', 404);

  const owner = file.grievance.protectedFiling
    ? await receiptOwns(request, file.grievance)
    : user.role === 'citizen' &&
      !!user.phone_hash &&
      user.phone_hash === file.grievance.phoneHash;
  const extension = file.name.toLowerCase().split('.').pop() ?? '';
  const contentType = imageContentTypes[extension];
  if (
    !owner ||
    !contentType ||
    !file.name.startsWith('officer-') ||
    !['RESOLVED', 'CLOSED'].includes(file.grievance.status)
  ) return failure('Resolution photo not found', 404);

  try {
    const encrypted = file.storageKey
      ? await readAttachmentBlob(file.storageKey)
      : file.content;
    if (!encrypted) return failure('Resolution photo is missing', 404);
    const bytes = decryptField(encrypted, file.grievanceId + ':file:' + file.id);
    return new NextResponse(bytes, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return failure('Resolution photo failed integrity verification or requires migration.', 409);
  }
}
