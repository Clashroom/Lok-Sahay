import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { getCitizenCCIDHistory } from '@/lib/identityDisclosure';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role !== 'citizen' || !user.phone_hash) {
    return failure('Citizen session required.', 403);
  }

  try {
    const citizen = await prisma.citizen.findUnique({
      where: { phoneHash: user.phone_hash },
      select: { id: true },
    });
    if (!citizen) {
      return NextResponse.json(
        { data: { entries: [], misuseReports: [] } },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const data = await getCitizenCCIDHistory(user.phone_hash, citizen.id);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not load privacy and access history.', 503);
  }
}
