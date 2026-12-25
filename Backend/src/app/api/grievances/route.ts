import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { categoryFor, failure, recordEvent, session } from '@/lib/portal';
import { parseCsvBoolean } from '@/lib/datasets';

const schema = z.object({
  description: z.string().trim().min(10).max(5000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  categoryId: z.string().trim().min(1).max(64),
  taluka: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(100),
  landmark: z.string().trim().max(300).optional(),
  language: z.string().trim().min(2).max(10).default('en'),
  protectedFiling: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
  if (Number(request.headers.get('content-length')) > 26 * 1024 * 1024) return failure('Upload too large', 413);
  const form = multipart ? await request.formData().catch(() => null) : null;
  const files = form?.getAll('files') ?? [];
  const attachments: { name: string; content: Buffer<ArrayBuffer> }[] = [];
  let bytes = 0;
  for (const file of files) {
    if (typeof file === 'string' || file.name.length > 255 || !file.size ||
        file.size > 5 * 1024 * 1024 || (bytes += file.size) > 25 * 1024 * 1024 || files.length > 20) {
      return failure('Invalid attachment. Maximum 5 MB per file, 25 MB total, 20 files.', 400);
    }
    attachments.push({ name: file.name, content: Buffer.from(await file.arrayBuffer()) });
  }
  let body: unknown;
  try {
    body = multipart ? JSON.parse(String(form?.get('details'))) : await request.json();
  } catch {
    return failure('Invalid grievance details', 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Grievance details are incomplete' } }, { status: 400 });
  }

  try {
    const category = await categoryFor(parsed.data.categoryId);
    if (!category) return failure('Unknown category', 400);
    const protectedFiling = parsed.data.protectedFiling || parseCsvBoolean(category.identity_hiding);
    const user = await session(request);
    if (!protectedFiling && (user?.role !== 'citizen' || !user.phone_hash)) {
      return failure('Verify your Aadhaar OTP before filing', 401);
    }
    const phoneHash = protectedFiling ? null : user!.phone_hash;
    const saved = await prisma.$transaction(async tx => {
      // Serialize quarterly ticket allocation and cluster membership.
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const submittedAt = new Date();
      const slaDays = Number(category.sla_days);
      const dueAt = new Date(submittedAt);
      dueAt.setTime(+submittedAt + slaDays * 86400000);

      const yy = String(submittedAt.getFullYear()).slice(-2);
      const quarter = (['A', 'B', 'C', 'D'] as const)[Math.floor(submittedAt.getMonth() / 3)];
      const idPrefix = `GRV${yy}${quarter}`;
      const latest = await tx.grievance.findFirst({
        where: { id: { startsWith: idPrefix } },
        orderBy: { id: 'desc' },
        select: { id: true },
      });
      const lastSeq = latest && /^\d{5}$/.test(latest.id.slice(idPrefix.length))
        ? Number.parseInt(latest.id.slice(idPrefix.length), 10)
        : 0;
      const ticketId = `${idPrefix}${String(lastSeq + 1).padStart(5, '0')}`;
      const grievance = await tx.grievance.create({
        data: {
          id: ticketId,
          categoryId: parsed.data.categoryId,
          departmentId: category.responsible_department_id,
          priority: parsed.data.priority ?? category.default_priority,
          descriptionMasked: parsed.data.description,
          descriptionEnc: Buffer.from(parsed.data.description, 'utf8'),
          language: parsed.data.language,
          taluka: parsed.data.taluka,
          locality: parsed.data.locality,
          landmarkEnc: parsed.data.landmark ? Buffer.from(parsed.data.landmark, 'utf8') : null,
          dueAt,
          sensitive: parseCsvBoolean(category.sensitive),
          identityHiding: protectedFiling,
          protectedFiling, submittedAt,
          attachments: { create: attachments },
          phoneHash,
          gateReason: 'Submitted for human review',
        },
      });

      if (!protectedFiling && !grievance.sensitive) {
        const peers = await tx.grievance.findMany({ where: {
          categoryId: grievance.categoryId, taluka: grievance.taluka, locality: grievance.locality,
          protectedFiling: false, sensitive: false, status: { notIn: ['CLOSED', 'RESOLVED'] },
        }, orderBy: { submittedAt: 'asc' } });
        if (peers.length > 1) {
          const incidentId = peers.find(p => p.incidentId)?.incidentId ?? 'INC-' + peers[0].id;
          await tx.grievance.updateMany({ where: { id: { in: peers.map(p => p.id) }, incidentId: null }, data: { incidentId } });
        }
      }
      await recordEvent(tx, protectedFiling ? 'PROTECTED_CITIZEN' : user!.id, 'citizen',
        'INTAKE_SUBMIT', ticketId, 'Submitted for human review');
      await tx.notification.create({ data: {
        grievanceId: ticketId, departmentId: grievance.departmentId, action: 'INTAKE_SUBMIT', delivery: initialDelivery(),
      } });
      return { id: ticketId, status: grievance.status, dueAt };
    });
    return NextResponse.json({ data: { grievance: saved } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not save the grievance' } }, { status: 503 });
  }
}
