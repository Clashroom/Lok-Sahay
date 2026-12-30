import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { requireSeniorOfficer } from '@/lib/disclosureAuthorization';
import { lookupGrievanceForCCID } from '@/lib/identityDisclosure';

export async function GET(request: NextRequest) {
  const user = await session(request);
  const staff = await requireSeniorOfficer(prisma, user);
  if (!staff) {
    return failure('Senior Officer authorization required.', 403);
  }

  const grievanceId = request.nextUrl.searchParams.get('grievanceId')?.trim();
  if (!grievanceId) {
    return failure('Enter a valid Grievance ID.', 400);
  }

  try {
    const result = await lookupGrievanceForCCID(staff, grievanceId);
    if (!result.ok) {
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json(
      { data: result.data },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Unable to look up grievance right now.', 503);
  }
}
