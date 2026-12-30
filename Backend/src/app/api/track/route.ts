import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { caseView, failure, session } from '@/lib/portal';
import { routineCases, staffCaseScope } from '@/lib/caseAccess';
import { receiptOwns } from '@/lib/privateReceipt';

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim().toUpperCase();
  if (!id) return failure('Ticket ID required', 400);
  try {
    const user = await session(request);
    const staff = user && user.role !== 'citizen';
    const scope = staff ? await staffCaseScope(prisma, user) : null;
    if (staff && !scope) return failure('Staff session required', 403);
    const visible = scope?.where ?? (user?.role === 'citizen' && user.phone_hash
      ? { OR: [routineCases, { phoneHash: user.phone_hash }] } : routineCases);
    const row = await prisma.grievance.findFirst({ where: { id, OR: [
      visible, ...(!staff ? [{ protectedFiling: true, trackingCodeHash: { not: null } }] : []),
    ] } });
    if (!row) return failure('Grievance not found', 404);
    const owner = row.protectedFiling ? !staff && await receiptOwns(request, row)
      : !!row.phoneHash && user?.role === 'citizen' && user.phone_hash === row.phoneHash;
    if (row.protectedFiling && !staff && !row.trackingCodeHash) return failure('Grievance not found', 404);
    const view = await caseView(row, owner || Boolean(staff), Boolean(staff));
    const resolutionPhotos = owner && ['RESOLVED', 'CLOSED'].includes(row.status)
      ? (await prisma.attachment.findMany({
          where: { grievanceId: row.id, name: { startsWith: 'officer-' } },
          select: { id: true, name: true },
          orderBy: { id: 'asc' },
        })).filter(file => /\.(jpe?g|png|webp|gif)$/i.test(file.name))
      : undefined;
    const grievance = resolutionPhotos ? { ...view, resolution_photos: resolutionPhotos } : view;
    return NextResponse.json({ data: { grievance, owner, anonymous: !staff && row.protectedFiling } },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Tracker unavailable');
  }
}
