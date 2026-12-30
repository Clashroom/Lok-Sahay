import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { caseView, failure, session } from '@/lib/portal';
import { routineCases, staffCaseScope } from '@/lib/caseAccess';
import { receiptOwns, receiptCookie } from '@/lib/privateReceipt';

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
      visible, ...(!staff && request.cookies.has(receiptCookie) ? [{ protectedFiling: true }] : []),
    ] } });
    if (!row) return failure('Grievance not found', 404);
    const owner = row.protectedFiling ? !staff && await receiptOwns(request, row)
      : !!row.phoneHash && user?.role === 'citizen' && user.phone_hash === row.phoneHash;
    if (row.protectedFiling && !staff && !owner) return failure('Grievance not found', 404);
    return NextResponse.json({ data: { grievance: await caseView(row, owner || Boolean(staff), Boolean(staff)), owner } },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Tracker unavailable');
  }
}
