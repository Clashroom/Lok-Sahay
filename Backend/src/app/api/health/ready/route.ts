import { NextResponse } from 'next/server';
import { getHealthReport } from '@/lib/healthChecks';

export async function GET() {
  const report = await getHealthReport();
  const ready = report.services.database === 'HEALTHY' && report.services.presidio === 'HEALTHY';
  return NextResponse.json(
    {
      data: {
        status: report.status,
        checkedAt: report.checkedAt,
        capabilities: report.capabilities,
      },
    },
    {
      status: ready ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
