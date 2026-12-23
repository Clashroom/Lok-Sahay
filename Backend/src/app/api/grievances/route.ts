import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../lib/db';
import { hashPhone, normalizeIndianPhone } from '../../../lib/citizenAuth';

const schema = z.object({
  description: z.string().trim().min(10).max(5000),
  categoryId: z.string().trim().min(1).max(64),
  taluka: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(100),
  landmark: z.string().trim().max(300).optional(),
  language: z.string().trim().min(2).max(10).default('en'),
  phone: z.string().trim().max(16).optional(),
  protectedFiling: z.boolean().default(false),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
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
    const submittedAt = new Date();
    const slaDays = category?.slaDays ?? 3;
    const dueAt = new Date(submittedAt);
    dueAt.setDate(dueAt.getDate() + slaDays);

    const yy = String(submittedAt.getFullYear()).slice(-2);
    const quarter = (['A', 'B', 'C', 'D'] as const)[Math.floor(submittedAt.getMonth() / 3)];
    const idPrefix = `GRV${yy}${quarter}`;
    const latest = await prisma.grievance.findFirst({
      where: { id: { startsWith: idPrefix } },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    const lastSeq = latest && /^\d{5}$/.test(latest.id.slice(idPrefix.length))
      ? Number.parseInt(latest.id.slice(idPrefix.length), 10)
      : 0;
    const ticketId = `${idPrefix}${String(lastSeq + 1).padStart(5, '0')}`;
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

    return NextResponse.json({ data: { grievance: { id: grievance.id, status: grievance.status, dueAt: grievance.dueAt } } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not save the grievance' } }, { status: 503 });
  }
}
