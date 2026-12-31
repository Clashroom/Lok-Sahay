import { requiresRoadVerification, type RoadRouting } from './roadPolicy';
import type { Prisma } from '@prisma/client';
import { decryptField } from './dataProtection';
import { readAttachmentBlob } from './attachmentStorage';

export function evidenceKey(files: {id:string}[]) {
  return JSON.stringify(files.map(file=>file.id).sort());
}

export async function resolutionProblem(tx: Prisma.TransactionClient, id: string, workflow: Prisma.JsonObject, note: string, routing: RoadRouting) {
  if (workflow.policy_category_unavailable) return 'Classify this case under the active policy before resolving it.';
  if (Array.isArray(workflow.follow_up) && workflow.follow_up.length) return 'Required intake answers are still pending.';
  if (!note.trim()) return 'Provide an officer work note.';
  if (routing?.categoryId === 'C001') {
    if (!requiresRoadVerification(routing, workflow)) return;
    const check = workflow.road_check;
    if (!check || typeof check !== 'object' || Array.isArray(check) || check.good !== true)
      return 'Verify the road repair photos first. Only Good evidence permits resolution.';
    const files = await tx.attachment.findMany({where:{grievanceId:id},select:{id:true}});
    if (check.key !== evidenceKey(files)) return 'Evidence changed. Verify the road repair again.';
    return;
  }
  if (workflow.evidence_mode !== 'before_after') return;
  const photos = await tx.attachment.findMany({ where: { grievanceId: id, name: { startsWith: 'officer-' } } });
  const photoBytes: Buffer[] = [];
  for (const file of photos) {
    if (!/\.(jpe?g|png|webp|gif)$/i.test(file.name)) continue;
    const encrypted = file.storageKey ? await readAttachmentBlob(file.storageKey) : file.content;
    if (!encrypted) continue;
    const bytes = decryptField(encrypted, id + ':file:' + file.id);
    if (photoBytes.some(first => !first.equals(bytes))) return;
    photoBytes.push(bytes);
  }
  return 'Upload distinct before and after photos.';
}
