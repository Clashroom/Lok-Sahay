import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { AuthUser } from '@/lib/authJwt';
import { prisma } from '@/lib/db';
import { staffCaseScope } from '@/lib/caseAccess';
import { failure, session } from '@/lib/portal';
import { initialDelivery, webhookConfig } from '@/lib/webhooks';

async function accessibleEvents(user: AuthUser): Promise<Prisma.NotificationWhereInput | null> {
  if (user.role !== 'citizen') {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return null;
    // Historical notification.departmentId may be stale after a transfer or reclassification.
    const cases = { grievance: scope.where };
    if (user.role === 'admin') return { OR: [cases, { callbackId: { not: null }, grievanceId: null }] };
    return { OR: [
      { ...cases, action: { notIn: ['ROUTING_LOOP', 'ASSIGN_PARALLEL', 'REOPEN_PARALLEL', 'REASSIGN_DEPT', 'COMPLETE_PARALLEL'] } },
      { ...cases, departmentId: user.department_id, action: { in: ['REASSIGN_DEPT', 'COMPLETE_PARALLEL'] } },
      { grievance: scope.readWhere, departmentId: user.department_id, action: { in: ['ASSIGN_PARALLEL', 'REOPEN_PARALLEL'] } },
    ] };
  }
  if (!user.phone_hash) return { OR: [] };
  return { grievance: { phoneHash: user.phone_hash, protectedFiling: false },
    NOT: { action: { in: ['ROUTING_LOOP', 'ASSIGN_PARALLEL', 'REOPEN_PARALLEL', 'COMPLETE_PARALLEL', 'REMOVE_PARALLEL'] } } };
}

// Both parties can see the full thread, but only incoming messages belong in the bell.
// Filter before pagination and counting, including for messages sent before this change.
function inboxFor(user: AuthUser, scope: Prisma.NotificationWhereInput): Prisma.NotificationWhereInput {
  const excluded = user.role === 'citizen' ? ['CITIZEN_REPLY_INFO'] : ['REQUEST_INFO'];
  if (user.role === 'admin') excluded.push('ASSIGN_PARALLEL', 'REOPEN_PARALLEL');
  if (user.role === 'citizen') excluded.push('PRIORITY_REVIEW', 'HUMAN_INTERVENTION', 'ESCALATION_ASSIGNED', 'SLA_BREACH');
  const recipients = user.role === 'admin' ? ['@admin', user.id] : user.role === 'citizen' ? [] : [user.id];
  return { AND: [scope, { OR: [{ recipientId: null }, { recipientId: { in: recipients } }] }],
    action: { notIn: excluded } };
}

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user) return failure('Sign in required', 401);
  const viewer = user.role + ':' + user.id;
  const scope = await accessibleEvents(user);
  if (!scope) return failure('Staff session required', 403);
  const inbox = inboxFor(user, scope);
  const admin = user.role === 'admin';
  const params = request.nextUrl.searchParams;
  const failedOnly = admin && params.get('failed') === '1';
  const cursor = params.get('before');
  if (cursor && !z.string().uuid().safeParse(cursor).success) return failure('Invalid cursor', 400);
  const [rows, unread, failed] = await prisma.$transaction([
    prisma.notification.findMany({
      // Failed webhooks are an admin operations queue, not personal notifications.
      where: failedOnly ? { ...scope, delivery: 'failed' } : inbox,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 21,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: { id: true, action: true, createdAt: true, grievanceId: true,
        callbackId: admin, delivery: admin, attempts: admin, reads: { where: { viewer }, select: { viewer: true } } },
    }),
    prisma.notification.count({ where: { ...inbox, reads: { none: { viewer } } } }),
    prisma.notification.count({ where: admin ? { ...scope, delivery: 'failed' } : { OR: [] } }),
  ]);
  const items = rows.slice(0, 20).map(({ reads, ...row }) => ({
    ...row, read: reads.length > 0, delivery: row.delivery?.replace(/^mock_/, ''),
  }));
  return NextResponse.json({ data: {
    items, unread, next: rows.length > 20 ? items[19].id : null,
    ...(admin && { failed, mode: webhookConfig().mode }),
  } }, { headers: { 'Cache-Control': 'private, no-store' } });
}

const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read'), id: z.string().uuid() }),
  z.object({ action: z.literal('readAll') }),
  z.object({ action: z.literal('retry'), id: z.string().uuid() }),
]);

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user) return failure('Sign in required', 401);
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Invalid notification action', 400);
  const input = parsed.data;
  const scope = await accessibleEvents(user);
  if (!scope) return failure('Staff session required', 403);
  if (input.action === 'retry') {
    if (user.role !== 'admin') return failure('Administrator required', 403);
    if (!webhookConfig().url) return failure('Webhook not configured', 409);
    const result = await prisma.notification.updateMany({
      where: { ...scope, id: input.id, delivery: 'failed' },
      data: { delivery: initialDelivery(), attempts: 0, attemptId: null, nextAttempt: new Date() },
    });
    if (!result.count) return failure('No failed delivery found', 409);
  } else {
    const viewer = user.role + ':' + user.id;
    const rows = await prisma.notification.findMany({
      where: { ...inboxFor(user, scope), ...(input.action === 'read' ? { id: input.id } : { reads: { none: { viewer } } }) },
      select: { id: true },
    });
    if (!rows.length && input.action === 'read') return failure('Notification not found', 404);
    await prisma.notificationRead.createMany({
      data: rows.map(row => ({ notificationId: row.id, viewer })), skipDuplicates: true,
    });
  }
  return NextResponse.json({ data: { saved: true } });
}
