import { NextResponse } from 'next/server';
import { getHealthReport } from '@/lib/healthChecks';
import { localMode, localNumber } from '@/lib/baileysSender';
import { whatsappWorkerStatus } from '@/lib/whatsappWorker';

export async function GET() {
  const report = await getHealthReport();
  const worker = whatsappWorkerStatus();
  const ready = report.services.database === 'HEALTHY' && report.services.presidio === 'HEALTHY';
  return NextResponse.json(
    {
      data: {
        status: report.status,
        checkedAt: report.checkedAt,
        capabilities: {
          ...report.capabilities,
          ...(localMode() && {
            whatsappOtp: !!localNumber(),
            whatsappUpdates: worker === 'ready' || worker === 'processing',
          }),
        },
        ...(localMode() && { whatsappWorker: worker }),
      },
    },
    {
      status: ready ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
