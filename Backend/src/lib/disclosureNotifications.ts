import type { Prisma } from '@prisma/client';
import { initialDelivery } from './webhooks';
import { whatsappEnabled, updatesEnabled } from './whatsapp';

/**
 * Dispatches privacy-safe CCID notifications into the existing durable Notification
 * table (doubling as the NotificationBell inbox and WhatsApp outbox).
 *
 * Citizen approval is NOT requested — citizens receive two DISTINCT notifications:
 *   1. CCID_APPROVED  (authorization granted)
 *   2. CCID_DISCLOSED (approved information actually accessed)
 *
 * Dashboard notifications are always stored even when WhatsApp is unavailable.
 */
export async function notifyCCIDRequested(
  tx: Prisma.TransactionClient,
  params: { grievanceId: string; departmentId: string; requestReference: string },
): Promise<void> {
  await tx.notification.create({
    data: {
      grievanceId: params.grievanceId,
      departmentId: params.departmentId,
      recipientId: '@admin',
      action: 'CCID_REQUESTED',
      dedupeKey: `ccid:${params.requestReference}:requested`,
      delivery: initialDelivery(),
    },
  });
}

export async function notifyCCIDDecision(
  tx: Prisma.TransactionClient,
  params: {
    grievanceId: string;
    departmentId: string;
    requestReference: string;
    officerId: string;
    approved: boolean;
    notifyCitizen: boolean;
  },
): Promise<{ citizenDelivery: 'queued' | 'unavailable' }> {
  await tx.notification.create({
    data: {
      grievanceId: params.grievanceId,
      departmentId: params.departmentId,
      recipientId: params.officerId,
      action: params.approved ? 'CCID_APPROVED' : 'CCID_REJECTED',
      dedupeKey: `ccid:${params.requestReference}:decision:${params.approved ? 'approved' : 'rejected'}`,
      delivery: initialDelivery(),
    },
  });

  if (!params.approved || !params.notifyCitizen) {
    return { citizenDelivery: 'unavailable' };
  }

  const waReady = whatsappEnabled() && updatesEnabled();
  await tx.notification.create({
    data: {
      grievanceId: params.grievanceId,
      departmentId: params.departmentId,
      recipientId: '@citizen',
      action: 'CCID_APPROVED',
      dedupeKey: `ccid:${params.requestReference}:citizen:approved`,
      delivery: initialDelivery(),
      whatsappState: waReady ? null : 'unavailable',
    },
  });
  return { citizenDelivery: waReady ? 'queued' : 'unavailable' };
}

export async function notifyCCIDDisclosed(
  tx: Prisma.TransactionClient,
  params: {
    grievanceId: string;
    departmentId: string;
    requestReference: string;
    notifyCitizen: boolean;
  },
): Promise<{ citizenDelivery: 'queued' | 'unavailable' }> {
  if (!params.notifyCitizen) return { citizenDelivery: 'unavailable' };
  const waReady = whatsappEnabled() && updatesEnabled();
  await tx.notification.create({
    data: {
      grievanceId: params.grievanceId,
      departmentId: params.departmentId,
      recipientId: '@citizen',
      action: 'CCID_DISCLOSED',
      dedupeKey: `ccid:${params.requestReference}:citizen:disclosed`,
      delivery: initialDelivery(),
      whatsappState: waReady ? null : 'unavailable',
    },
  });
  return { citizenDelivery: waReady ? 'queued' : 'unavailable' };
}

export async function notifyCCIDMisuseReport(
  tx: Prisma.TransactionClient,
  params: { grievanceId: string; departmentId: string; reportReference: string },
): Promise<void> {
  // Routed to independent oversight desk — never to requesting officer or approving admin.
  await tx.notification.create({
    data: {
      grievanceId: params.grievanceId,
      departmentId: params.departmentId,
      recipientId: '@oversight',
      action: 'CCID_MISUSE_REPORT',
      dedupeKey: `ccid-misuse:${params.reportReference}`,
      delivery: initialDelivery(),
    },
  });
}
