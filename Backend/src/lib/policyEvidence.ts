import type { Prisma } from '@prisma/client';
import { decryptField } from './dataProtection';

export async function resolutionProblem(tx: Prisma.TransactionClient, id: string, workflow: Prisma.JsonObject, note: string) {
  if (Array.isArray(workflow.follow_up) && workflow.follow_up.length) return 'Required intake answers are still pending.';
  if (!note.trim()) return 'Provide an officer work note.';
  if (workflow.evidence_mode !== 'before_after') return;
  const photos = await tx.attachment.findMany({ where: { grievanceId: id, name: { startsWith: 'officer-' } } });
  let first: Buffer | undefined;
  for (const file of photos) {
    if (!/\.(jpe?g|png|webp|gif)$/i.test(file.name)) continue;
    const bytes = decryptField(file.content, id + ':file:' + file.id);
    if (first && !first.equals(bytes)) return;
    first = bytes;
  }
  return 'Upload distinct before and after photos.';
}
