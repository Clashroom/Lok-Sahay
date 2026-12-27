import { NextRequest, NextResponse } from 'next/server';
import { getHealthReport } from '@/lib/healthChecks';
import { failure, session } from '@/lib/portal';

export async function GET(request: NextRequest) {
  if ((await session(request))?.role !== 'admin') {
    return failure('Admin session required', 403);
  }
  const force = request.nextUrl.searchParams.get('refresh') === '1';
  const report = await getHealthReport(force);
  return NextResponse.json(report, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
