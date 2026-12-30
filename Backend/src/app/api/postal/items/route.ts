import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { encryptField } from '@/lib/dataProtection';
import { failure, recordEvent, session } from '@/lib/portal';
import { kickPostalWorker } from '@/lib/postalWorker';
import { validateEvidenceContent } from '@/lib/evidenceValidation';

const MAX_PAGES = 10;
const MAX_PAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

function buildSlipPrefix(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const mon = date.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  return `${day}${mon}-`;
}

function isPostalAuthorized(role?: string): boolean {
  return role === 'postal_desk' || role === 'admin';
}

function sanitizeDraft(draft: unknown): Record<string, unknown> | null {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  return draft as Record<string, unknown>;
}

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || !isPostalAuthorized(user.role)) {
    return failure('Authorized inward mail session required', 403);
  }

  const statusFilter = request.nextUrl.searchParams.get('status')?.trim().toUpperCase();
  const where = {
    ...(user.role === 'postal_desk' ? { uploadedById: user.id } : {}),
    ...(statusFilter && statusFilter !== 'ALL' ? { status: statusFilter } : {}),
  };

  const [items, countsRaw] = await Promise.all([
    prisma.postalMailItem.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
      include: {
        pages: {
          orderBy: { pageNumber: 'asc' },
          select: { id: true, pageNumber: true, mimeType: true, sizeBytes: true },
        },
        grievance: {
          select: { id: true, status: true, departmentId: true, priority: true, categoryId: true },
        },
      },
    }),
    prisma.postalMailItem.groupBy({
      by: ['status'],
      where: user.role === 'postal_desk' ? { uploadedById: user.id } : {},
      _count: { _all: true },
    }),
  ]);

  const counts: Record<string, number> = {};
  for (const row of countsRaw) {
    counts[row.status] = row._count._all;
  }

  return NextResponse.json(
    {
      data: {
        items: items.map(item => ({
          id: item.id,
          slipCode: item.slipCode,
          status: item.status,
          isComplaint: item.isComplaint,
          classificationReason: item.classificationReason,
          ocrProvider: item.ocrProvider,
          ocrModel: item.ocrModel,
          ocrConfidence: item.ocrConfidence,
          extractedDraft: sanitizeDraft(item.extractedDraft),
          grievanceId: item.grievanceId,
          grievance: item.grievance,
          errorCode: item.errorCode,
          errorMessage: item.errorMessage,
          retryCount: item.retryCount,
          handledAt: item.handledAt,
          imagesPurgedAt: item.imagesPurgedAt,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          pages: item.pages.map(p => ({
            ...p,
            url: `/api/postal/items/${item.id}/pages/${p.id}`,
          })),
        })),
        counts,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || !isPostalAuthorized(user.role)) {
    return failure('Authorized inward mail session required', 403);
  }

  const form = await request.formData().catch(() => null);
  if (!form) return failure('Invalid multipart upload', 400);

  const rawFiles = form.getAll('pages').filter((f): f is File => f instanceof File && f.size > 0);
  if (!rawFiles.length) return failure('Attach at least one scanned page image.', 400);
  if (rawFiles.length > MAX_PAGES) return failure(`Maximum ${MAX_PAGES} pages per letter.`, 400);

  const pages: Array<{ id: string; pageNumber: number; mimeType: string; bytes: Buffer; sizeBytes: number }> = [];
  let totalBytes = 0;

  for (let i = 0; i < rawFiles.length; i += 1) {
    const file = rawFiles[i];
    if (file.size > MAX_PAGE_BYTES) return failure(`Each page must be under 5 MB.`, 400);
    totalBytes += file.size;
    if (totalBytes > MAX_PAGES * MAX_PAGE_BYTES) return failure('Upload too large.', 413);

    const mime = (file.type || 'image/jpeg').toLowerCase();
    if (!ALLOWED_MIME.has(mime)) {
      return failure('Supported scan formats: JPG, PNG, WebP, or PDF.', 400);
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const validated = validateEvidenceContent(file.name || `scan-${i + 1}.jpg`, bytes);
    if (!validated.ok) return failure(validated.message, 400);

    pages.push({
      id: randomUUID(),
      pageNumber: i + 1,
      mimeType: mime,
      bytes,
      sizeBytes: bytes.byteLength,
    });
  }

  const mailItemId = randomUUID();
  const created = await prisma.$transaction(async tx => {
    await tx.$executeRaw`LOCK TABLE "postal_mail_items" IN SHARE ROW EXCLUSIVE MODE`;
    const prefix = buildSlipPrefix(new Date());
    const latest = await tx.postalMailItem.findFirst({
      where: { slipCode: { startsWith: prefix } },
      orderBy: { slipCode: 'desc' },
      select: { slipCode: true },
    });
    const prevSeq = latest ? Number.parseInt(latest.slipCode.slice(prefix.length), 10) : 0;
    const slipCode = `${prefix}${String((Number.isFinite(prevSeq) ? prevSeq : 0) + 1).padStart(3, '0')}`;

    const item = await tx.postalMailItem.create({
      data: {
        id: mailItemId,
        slipCode,
        uploadedById: user.id,
        departmentId: user.department_id,
        status: 'QUEUED_OCR',
        pages: {
          create: pages.map(p => ({
            id: p.id,
            pageNumber: p.pageNumber,
            mimeType: p.mimeType,
            contentEnc: encryptField(p.bytes, `${mailItemId}:page:${p.id}`),
            sizeBytes: p.sizeBytes,
          })),
        },
      },
      include: {
        pages: {
          orderBy: { pageNumber: 'asc' },
          select: { id: true, pageNumber: true, mimeType: true, sizeBytes: true },
        },
      },
    });

    await recordEvent(
      tx,
      user.id,
      user.role,
      'POSTAL_SCAN_UPLOAD',
      item.id,
      `Queued inward mail ${slipCode} (${pages.length} page${pages.length === 1 ? '' : 's'})`,
      'system',
    );
    return item;
  });

  kickPostalWorker();

  return NextResponse.json(
    {
      data: {
        id: created.id,
        slipCode: created.slipCode,
        status: created.status,
        pageCount: created.pages.length,
        createdAt: created.createdAt,
      },
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } },
  );
}
