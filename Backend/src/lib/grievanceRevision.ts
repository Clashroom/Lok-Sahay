import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { prisma } from './db';

// PostgreSQL changes xmin on every row update, including writes outside Prisma.
// Only fingerprint rows this session can read; never send case IDs or contents.
export async function grievanceRevision(where: Prisma.GrievanceWhereInput, epoch?: number) {
  const revision = await prisma.$transaction(async tx => {
    const rows = await tx.grievance.findMany({ where, select: { id: true } });
    const ids = rows.map(row => row.id);
    const [result] = await tx.$queryRaw<{ revision: string }[]>`
      SELECT md5(coalesce(string_agg(id || ':' || xmin::text, ',' ORDER BY id), '')) AS revision
      FROM grievances WHERE id = ANY(${ids}::text[])
    `;
    return epoch === undefined ? result.revision : `${result.revision}:${epoch}`;
  }, { isolationLevel: 'RepeatableRead' });
  return NextResponse.json({ data: { revision } }, { headers: { 'Cache-Control': 'private, no-store' } });
}
