import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { CCID_MISUSE_CATEGORIES } from '@/lib/disclosureAuthorization';
import { submitCCIDMisuseReport } from '@/lib/identityDisclosure';

const misuseSchema = z.object({
  requestId: z.string().trim().min(1).max(128),
  category: z.enum(CCID_MISUSE_CATEGORIES),
  description: z.string().trim().min(15, 'Please describe the concern (at least 15 characters).').max(1500),
  evidenceNote: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role !== 'citizen' || !user.phone_hash) {
    return failure('Citizen session required.', 403);
  }

  const parsed = misuseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid misuse report.' } },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  try {
    const citizen = await prisma.citizen.findUnique({
      where: { phoneHash: user.phone_hash },
      select: { id: true },
    });
    if (!citizen) return failure('Citizen record not found.', 404);

    const result = await submitCCIDMisuseReport(
      { id: citizen.id, phoneHash: user.phone_hash },
      parsed.data,
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: { message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json(
      { data: result.data },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Could not submit misuse report.', 503);
  }
}
