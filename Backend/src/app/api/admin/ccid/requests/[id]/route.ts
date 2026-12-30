import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { CCID_FIELDS, requireAdminStaff } from '@/lib/disclosureAuthorization';
import { reviewDisclosureRequest } from '@/lib/identityDisclosure';

const reviewSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('approve'),
    approvedFields: z.array(z.enum(CCID_FIELDS)).min(1),
    confirmed: z.literal(true),
  }),
  z.object({
    decision: z.literal('reject'),
    rejectionReason: z.string().trim().min(5, 'Enter a reason for rejection.').max(500),
  }),
]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await session(request);
  const admin = await requireAdminStaff(prisma, user);
  if (!admin) return failure('Administrator authorization required.', 403);

  const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid review payload.' } },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const { id } = await context.params;
  try {
    const result = await reviewDisclosureRequest(
      admin,
      id,
      parsed.data.decision === 'approve'
        ? { decision: 'approve', approvedFields: parsed.data.approvedFields }
        : { decision: 'reject', rejectionReason: parsed.data.rejectionReason },
    );
    if (!result.ok) {
      return NextResponse.json(
        { error: { message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json({ data: result.data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Decision could not be recorded because mandatory audit failed.', 503);
  }
}
