import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { decryptField } from '@/lib/dataProtection';

export async function GET(request: NextRequest) {
  if ((await session(request))?.role !== 'admin') return failure('Admin session required', 403);
  const data = await prisma.callback.findMany({ orderBy: { createdAt: 'desc' } });
  return NextResponse.json({ data: data.map(row => {
    let phone = '[WITHHELD]';
    if (row.phoneEnc) {
      try { phone = decryptField(row.phoneEnc, row.id + ':callback:phone').toString(); }
      catch { phone = '[WITHHELD: integrity verification failed]'; }
    }
    return { ...row, phone, phoneEnc: undefined };
  }) });
}
