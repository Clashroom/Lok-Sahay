import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import {
  CCID_FIELDS,
  CCID_REASON_CATEGORIES,
  requireSeniorOfficer,
} from '@/lib/disclosureAuthorization';
import { createDisclosureRequest, listOfficerCCIDRequests } from '@/lib/identityDisclosure';

const createSchema = z.object({
  grievanceId: z.string().trim().min(3).max(64),
  reasonCategory: z.enum(CCID_REASON_CATEGORIES),
  requestedFields: z.array(z.enum(CCID_FIELDS)).min(1).max(CCID_FIELDS.length),
  justification: z.string().trim().min(30, 'Justification must be at least 30 characters.').max(1000),
  declarationAccepted: z.literal(true),
});

export async function GET(request: NextRequest) {
  const user = await session(request);
  const staff = await requireSeniorOfficer(prisma, user);
  if (!staff) return failure('Senior Officer authorization required.', 403);

  const params = request.nextUrl.searchParams;
  try {
    const data = await listOfficerCCIDRequests(staff, {
      status: params.get('status') ?? undefined,
      search: params.get('search') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
      page: Number(params.get('page') ?? '1') || 1,
      pageSize: Number(params.get('pageSize') ?? '10') || 10,
    });
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not load disclosure requests.', 503);
  }
}

export async function POST(request: NextRequest) {
  const user = await session(request);
  const staff = await requireSeniorOfficer(prisma, user);
  if (!staff) return failure('Senior Officer authorization required.', 403);

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Invalid request payload.' } },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  try {
    const uniqueFields = [...new Set(parsed.data.requestedFields)];
    const result = await createDisclosureRequest(staff, {
      grievanceId: parsed.data.grievanceId,
      reasonCategory: parsed.data.reasonCategory,
      requestedFields: uniqueFields,
      justification: parsed.data.justification,
    });
    if (!result.ok) {
      return NextResponse.json(
        {
          error: {
            code: 'code' in result ? result.code : 'REQUEST_REJECTED',
            message: result.message,
            ...('existingRequestId' in result ? { existingRequestId: result.existingRequestId } : {}),
          },
        },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json(
      { data: result.data },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Could not submit disclosure request. Audit trail required.', 503);
  }
}
