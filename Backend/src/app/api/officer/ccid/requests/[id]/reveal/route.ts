import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { requireSeniorOfficer } from '@/lib/disclosureAuthorization';
import { revealApprovedDetails } from '@/lib/identityDisclosure';

const revealSchema = z.object({
  password: z.string().min(1).max(128),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const user = await session(request);
  const staff = await requireSeniorOfficer(prisma, user);
  if (!staff) return failure('Senior Officer authorization required.', 403);

  const parsed = revealSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure('Password reauthentication is required.', 400);
  }

  const { id } = await context.params;
  try {
    const result = await revealApprovedDetails(staff, id, parsed.data.password);
    if (!result.ok) {
      return NextResponse.json(
        { error: { code: 'code' in result ? result.code : 'DISCLOSURE_DENIED', message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json({ data: result.data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Disclosure denied because mandatory audit recording failed.', 503);
  }
}
