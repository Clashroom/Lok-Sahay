import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { requireSeniorOfficer } from '@/lib/disclosureAuthorization';
import { withdrawDisclosureRequest } from '@/lib/identityDisclosure';

const patchSchema = z.object({
  action: z.literal('withdraw'),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await session(request);
  const staff = await requireSeniorOfficer(prisma, user);
  if (!staff) return failure('Senior Officer authorization required.', 403);

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Invalid action.', 400);

  const { id } = await context.params;
  try {
    const result = await withdrawDisclosureRequest(staff, id);
    if (!result.ok) {
      return NextResponse.json(
        { error: { message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json({ data: result.data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not withdraw request.', 503);
  }
}
