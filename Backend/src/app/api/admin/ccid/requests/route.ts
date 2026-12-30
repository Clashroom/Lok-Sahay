import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { requireAdminStaff } from '@/lib/disclosureAuthorization';
import { getAdminCCIDRequestDetail, listAdminCCIDDashboard } from '@/lib/identityDisclosure';

export async function GET(request: NextRequest) {
  const user = await session(request);
  const admin = await requireAdminStaff(prisma, user);
  if (!admin) return failure('Administrator authorization required.', 403);

  const params = request.nextUrl.searchParams;
  const detailId = params.get('id')?.trim();
  try {
    if (detailId) {
      const detail = await getAdminCCIDRequestDetail(detailId);
      if (!detail) return failure('Disclosure request not found.', 404);
      return NextResponse.json({ data: detail }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const data = await listAdminCCIDDashboard({
      tab: params.get('tab') ?? 'pending',
      status: params.get('status') ?? undefined,
      departmentId: params.get('departmentId') ?? undefined,
      search: params.get('search') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
      page: Number(params.get('page') ?? '1') || 1,
      pageSize: Number(params.get('pageSize') ?? '10') || 10,
    });
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not load identity disclosure approvals.', 503);
  }
}
