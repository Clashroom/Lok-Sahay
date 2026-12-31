import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { staffCaseScope } from '@/lib/caseAccess';
import { failure, recordEvent, session, workflowOf } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';
import { readAttachmentBlob } from '@/lib/attachmentStorage';
import { decryptField } from '@/lib/dataProtection';
import { requiresRoadVerification, roadVerificationScope } from '@/lib/roadPolicy';
import { compareRoad } from '@/lib/roadVision';
import { evidenceKey } from '@/lib/policyEvidence';
import type { Attachment } from '@prisma/client';

async function readPhoto(file: Attachment) {
  const encrypted = file.storageKey ? await readAttachmentBlob(file.storageKey) : file.content;
  if (!encrypted) throw new Error('Missing photo');
  return decryptField(encrypted, file.grievanceId + ':file:' + file.id);
}

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required',403);
  const scope = await staffCaseScope(prisma,user);
  if (!scope) return failure('Staff session required',403);
  const parsed = z.object({id:z.string(),before:z.string(),after:z.string()}).strict().safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return failure('Select before and after photos.',400);
  const {id,before,after} = parsed.data;
  const where = { AND:[scope.where], id, ...roadVerificationScope, routingLocked:false, escalationHold:null };
  const row = await prisma.grievance.findFirst({where,include:{attachments:true}});
  if (!row || !requiresRoadVerification(row, workflowOf(row)) || ['RESOLVED','CLOSED'].includes(row.status)) return failure('Open, untransferred pothole case required.',409);
  const photos = row.attachments.filter(f=>/\.(jpe?g|png|webp|gif)$/i.test(f.name));
  const original = photos.find(f=>f.id===before);
  const repair = photos.find(f=>f.id===after && f.name.startsWith('officer-'));
  if (!original || !repair || (original.name.startsWith('officer-') && photos.some(f=>!f.name.startsWith('officer-'))))
    return failure('Use the complaint photo when available and an officer after photo.',400);
  const key = evidenceKey(row.attachments);
  let assessment;
  try {
    assessment = await compareRoad(await readPhoto(original),await readPhoto(repair),
      JSON.stringify({ complaint:row.descriptionMasked, taluka:row.taluka, locality:row.locality, filed:row.submittedAt }));
  } catch { return failure('Road check unavailable. Check Ollama and qwen3.5:2b, then retry.',503); }

  return prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM grievances WHERE id = ${id} FOR UPDATE`;
    const latestScope = await staffCaseScope(tx,user);
    if (!latestScope) return failure('Staff session required',403);
    const current = await tx.grievance.findFirst({where:{...where,AND:[latestScope.where]},include:{attachments:{select:{id:true}}}});
    if (!current || !requiresRoadVerification(current, workflowOf(current)) || current.slaCycle!==row.slaCycle || current.status!==row.status ||
        current.descriptionMasked!==row.descriptionMasked || current.locality!==row.locality ||
        current.taluka!==row.taluka || evidenceKey(current.attachments)!==key)
      return failure('Case changed. Refresh and verify again.',409);
    const road_check = {...assessment,key,before,after,checkedAt:new Date().toISOString()};
    await tx.grievance.update({where:{id},data:{workflow:encryptWorkflow({...workflowOf(current),road_check},id)}});
    await recordEvent(tx,user.id,user.role,assessment.good?'ROAD_CHECK_GOOD':'ROAD_REVIEW_REQUIRED',id,
      'Road evidence: '+before+' / '+after);
    return NextResponse.json({data:road_check});
  });
}
