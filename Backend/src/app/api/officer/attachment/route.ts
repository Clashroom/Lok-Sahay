import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, recordEvent, session } from '@/lib/portal';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_FILES_PER_UPLOAD = 10;
const ALLOWED_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'pdf',
  'doc',
  'docx',
  'txt',
]);

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop()?.trim() || 'evidence';
  return base.replace(/[^\w.\- ()]/g, '_').slice(0, 120);
}

function hasAllowedExtension(fileName: string): boolean {
  const parts = fileName.toLowerCase().split('.');
  if (parts.length < 2) return false;
  return ALLOWED_EXTENSIONS.has(parts[parts.length - 1]);
}

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return failure('Missing attachment ID', 400);
  const file = await prisma.attachment.findUnique({ where: { id } });
  if (!file) return failure('Attachment not found', 404);
  return new NextResponse(Buffer.from(file.content), {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  if (Number(request.headers.get('content-length')) > 26 * 1024 * 1024) {
    return failure('Upload too large. Maximum 25 MB per request.', 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure('Invalid multipart upload payload.', 400);
  }

  const grievanceId = String(form.get('grievanceId') ?? '').trim().toUpperCase();
  if (!grievanceId) return failure('Grievance ID is required.', 400);

  const files = form.getAll('files').filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) return failure('Select at least one image or document.', 400);
  if (files.length > MAX_FILES_PER_UPLOAD) {
    return failure(`Maximum ${MAX_FILES_PER_UPLOAD} files per upload.`, 400);
  }

  let totalBytes = 0;
  const prepared: { name: string; content: Buffer<ArrayBuffer> }[] = [];

  for (const file of files) {
    const safeName = sanitizeFileName(file.name);
    if (!hasAllowedExtension(safeName)) {
      return failure(
        `Unsupported file type for "${safeName}". Allowed: JPG, PNG, WebP, GIF, PDF, DOC, DOCX, TXT.`,
        400
      );
    }
    if (file.size === 0) {
      return failure(`File "${safeName}" is empty.`, 400);
    }
    if (file.size > MAX_FILE_BYTES) {
      return failure(`"${safeName}" exceeds the 5 MB per-file limit.`, 400);
    }
    totalBytes += file.size;
    if (totalBytes > MAX_TOTAL_BYTES) {
      return failure('Total upload size exceeds 25 MB.', 400);
    }
    prepared.push({
      name: safeName,
      content: Buffer.from(await file.arrayBuffer()),
    });
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const exists = await tx.grievance.findUnique({
        where: { id: grievanceId },
        select: { id: true },
      });
      if (!exists) return null;

      const rows: { id: string; name: string }[] = [];
      for (const item of prepared) {
        const saved = await tx.attachment.create({
          data: {
            grievanceId,
            name: item.name,
            content: item.content,
          },
          select: { id: true, name: true },
        });
        rows.push(saved);
      }

      await recordEvent(
        tx,
        user.id,
        user.role,
        'EVIDENCE_UPLOADED',
        grievanceId,
        `Uploaded ${rows.length} evidence file(s): ${rows.map((r) => r.name).join(', ')}`,
        'case'
      );

      return rows;
    });

    if (!created) return failure('Grievance not found.', 404);
    return NextResponse.json({ data: { attachments: created } }, { status: 201 });
  } catch {
    return failure('Could not save evidence files.');
  }
}
