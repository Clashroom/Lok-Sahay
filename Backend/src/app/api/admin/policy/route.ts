import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { session, failure } from '@/lib/portal';
import { activatePolicy } from '@/lib/activatePolicy';
import { policyDirectory } from '@/lib/datasets';
import { activePolicy, badMasters, evaluatePolicy, InvalidPolicy } from '@/lib/livePolicy';

export async function GET(request: NextRequest) {
  if ((await session(request))?.role !== 'admin') return failure('Admin session required', 403);
  const data = await prisma.$transaction(async tx => {
    const s = await activePolicy(tx);
    const log = await tx.policyLog.findMany({ orderBy: { id: 'desc' },
      select: { id: true, version: true, activatedAt: true, affected: true } });
    const open = await tx.grievance.findFirst({
      where: { categoryId: 'C001', taluka: 'Nanded', sensitive: false, identityHiding: false, protectedFiling: false,
        status: { notIn: ['CLOSED','RESOLVED'] } },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, submittedAt: true, departmentId: true, assignee: true, dueAt: true, escalationLevel: true },
    });
    const demos = ['Nanded', 'Hadgaon'].map(taluka => ({ taluka,
      ...evaluatePolicy(s, s.categories.find(c => c.category_id === 'C001')!, taluka, new Date('2026-12-29')) }));
    const ticket = open && { ...open, dutyDesk: s.departments.find(d => d.department_id === open.departmentId)?.department_name };
    const counts = { categories: s.categories.length, departments: s.departments.length, rules: s.rules.length, fields: s.fields.length };
    return { version: s.version, log, open: ticket, demos, badMasters, counts, directory: await policyDirectory(s) };
  }, { isolationLevel: 'RepeatableRead' });
  return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if ((await session(request))?.role !== 'admin') return failure('Admin session required', 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.version !== 'string') return failure('Select a policy version', 400);
  try {
    return NextResponse.json({ data: await activatePolicy(body.version, body.bad) });
  } catch (e) {
    if (e instanceof InvalidPolicy) return failure(e.message, 400);
    return failure('Activation failed. No policy or case changes committed.');
  }
}
