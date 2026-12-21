import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../lib/db';
import { hashPhone, normalizeIndianPhone } from '../../../lib/citizenAuth';
import {
  extractSessionIdFromRequest,
  resolveAuthenticatedUserId,
  safeTelemetryErrorCode,
  withTrace,
} from '@/lib/telemetry/tracing';

export const runtime = 'nodejs';

const schema = z.object({
  description: z.string().trim().min(10).max(5000),
  categoryId: z.string().trim().min(1).max(64),
  taluka: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(100),
  landmark: z.string().trim().max(300).optional(),
  language: z.string().trim().min(2).max(10).default('en'),
  phone: z.string().trim().max(16).optional(),
  protectedFiling: z.boolean().default(false),
  sessionId: z.string().max(128).optional(),
});

export async function POST(request: Request) {
  const startedAt = Date.now();
  const rawBody = await request.json().catch(() => null);
  const bodyRecord = rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : null;
  const sessionId = extractSessionIdFromRequest(
    request,
    typeof bodyRecord?.sessionId === 'string' ? bodyRecord.sessionId : undefined,
  );
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Grievance details are incomplete' } }, { status: 400 });
  }

  let phoneHash: string | undefined;
  if (parsed.data.phone) {
    const phone = normalizeIndianPhone(parsed.data.phone);
    if (!phone) {
      return NextResponse.json({ error: { code: 'INVALID_PHONE', message: 'Enter a valid Indian mobile number' } }, { status: 400 });
    }
    phoneHash = hashPhone(phone);
  }

  try {
    const category = await prisma.category.findUnique({ where: { id: parsed.data.categoryId } });
    const isSensitive = Boolean(
      parsed.data.protectedFiling || category?.sensitive || category?.identityHiding,
    );
    const userId = isSensitive ? undefined : await resolveAuthenticatedUserId(request);

    return await withTrace(
      {
        name: 'grievance-submit',
        sessionId,
        userId,
        tags: ['grievance', 'intake'],
        exclude: isSensitive,
        metadata: {
          route: '/api/grievances',
          categoryId: parsed.data.categoryId,
          language: parsed.data.language,
          hasSessionId: Boolean(sessionId),
        },
      },
      async (trace) => {
        const submittedAt = new Date();
        const slaDays = category?.slaDays ?? 3;
        const dueAt = new Date(submittedAt);
        dueAt.setDate(dueAt.getDate() + slaDays);

        const ticketId = `LOK-2026-${String(Date.now()).slice(-8)}`;
        const grievance = await prisma.grievance.create({
          data: {
            id: ticketId,
            categoryId: parsed.data.categoryId,
            departmentId: category?.responsibleDepartmentId ?? 'D020',
            priority: category?.defaultPriority ?? 'MEDIUM',
            descriptionMasked: parsed.data.description,
            descriptionEnc: Buffer.from(parsed.data.description, 'utf8'),
            language: parsed.data.language,
            taluka: parsed.data.taluka,
            locality: parsed.data.locality,
            landmarkEnc: parsed.data.landmark ? Buffer.from(parsed.data.landmark, 'utf8') : null,
            dueAt,
            sensitive: category?.sensitive ?? false,
            identityHiding: parsed.data.protectedFiling || (category?.identityHiding ?? false),
            protectedFiling: parsed.data.protectedFiling,
            phoneHash,
            gateReason: 'Submitted for human review',
          },
        });

        trace.update({
          statusMessage: 'created',
          metadata: {
            ticketId: grievance.id,
            status: grievance.status,
            categoryId: parsed.data.categoryId,
            language: parsed.data.language,
            latencyMs: Date.now() - startedAt,
          },
        });

        return NextResponse.json({ data: { grievance: { id: grievance.id, status: grievance.status, dueAt: grievance.dueAt } } }, { status: 201 });
      },
    );
  } catch (err) {
    const errorCode = safeTelemetryErrorCode(err);
    console.warn(`[Grievance] Submit failed (${errorCode}).`);
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not save the grievance' } }, { status: 503 });
  }
}
