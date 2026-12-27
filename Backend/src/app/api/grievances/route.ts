import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { categoryFor, failure, recordEvent, session } from '@/lib/portal';
import { parseCsvBoolean } from '@/lib/datasets';
import { duplicateAgent } from '@/lib/caseAgents';
import { screenIntake } from '@/lib/intakeSafety';
import { encryptField } from '@/lib/dataProtection';
import { issueReceipt } from '@/lib/privateReceipt';
import { recordAgentResult, withTrace } from '@/lib/telemetry/tracing';
import { validateEvidenceContent } from '@/lib/evidenceValidation';

const schema = z.object({
  description: z.string().trim().min(10).max(5000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  categoryId: z.string().trim().min(1).max(64),
  taluka: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(100),
  landmark: z.string().trim().max(300).optional(),
  language: z.enum(['en', 'hi', 'mr']).default('en'),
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
    const content = Buffer.from(await file.arrayBuffer());
    const validated = validateEvidenceContent(file.name, content);
    if (!validated.ok) return failure(validated.message, 400);
    attachments.push({ name: file.name, content });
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
    const { description, taluka, locality, landmark = '' } = parsed.data;
    const screening = await screenIntake([description, taluka, locality, landmark],
      parsed.data.protectedFiling || parseCsvBoolean(category.identity_hiding) || parseCsvBoolean(category.sensitive));
    const { protectedFiling, reasonCodes, safetyFlagged } = screening;
    const [summary, safeTaluka, safeLocality, safeLandmark] = screening.fields;
    const receipt = protectedFiling ? issueReceipt() : null;
    const user = await session(request);
    if (!protectedFiling && (user?.role !== 'citizen' || !user.phone_hash)) {
      return failure('Verify your Aadhaar OTP before filing', 401);
    }
    const phoneHash = protectedFiling ? null : user!.phone_hash;
    const save = () => prisma.$transaction(async tx => {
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
          descriptionMasked: summary,
          descriptionEnc: encryptField(summary, ticketId + ':description'),
          language: parsed.data.language,
          taluka: safeTaluka,
          locality: safeLocality,
          landmarkEnc: safeLandmark ? encryptField(safeLandmark, ticketId + ':landmark') : null,
          dueAt,
          sensitive: parseCsvBoolean(category.sensitive),
          identityHiding: protectedFiling,
          protectedFiling, submittedAt,
          attachments: { create: attachments.map((file, index) => {
            const id = crypto.randomUUID();
            const suffix = file.name.match(/\.[a-z0-9]{1,6}$/i)?.[0] ?? '';
            return { id, name: 'evidence-' + (index + 1) + suffix,
              content: encryptField(file.content, ticketId + ':file:' + id) };
          }) },
          phoneHash,
          trackingCodeHash: receipt?.verifier,
          status: screening.requiresHumanReview ? 'PENDING_REVIEW' : 'RECEIVED',
          gateOutcome: 'HUMAN_REVIEW',
          gateReason: reasonCodes.join(', ') || 'Submitted for human review',
          workflow: { screeningVersion: 1, safetyFlagged, requiresHumanReview: true, reasonCodes,
            retrievalEligible: !screening.manualOnly },
        },
      });

      const linked = screening.manualOnly ? grievance : await duplicateAgent(tx, grievance);
      await recordEvent(tx, protectedFiling ? 'PROTECTED_CITIZEN' : user!.id, 'citizen',
        'INTAKE_SUBMIT', ticketId, 'Submitted for human review');
      await tx.notification.create({ data: {
        grievanceId: ticketId, departmentId: linked.departmentId, action: 'INTAKE_SUBMIT', delivery: initialDelivery(),
      } });
      return { id: ticketId, status: linked.status, dueAt, linked: !!linked.incidentId };
    });
    return await withTrace('duplicate-agent', request, { protectedFiling, knownDetails: { categoryId: category.category_id } }, async () => {
      const { linked, ...saved } = await save();
      recordAgentResult(Number(linked), 'linked');
      return NextResponse.json({ data: { grievance: saved, privateReceipt: receipt?.receipt, safetyFlagged,
        requiresHumanReview: true, reasonCodes } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }, Date.now());
  } catch {
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not save the grievance' } }, { status: 503 });
  }
}
