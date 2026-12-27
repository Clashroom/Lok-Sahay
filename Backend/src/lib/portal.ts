import type { Grievance, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './authJwt';
import { readDataset } from './datasets';
import { readLandmark } from './dataProtection';
import { decryptWorkflow } from './protectedWorkflow';
export { recordEvent } from './audit';

export function failure(message: string, status = 503) {
  return NextResponse.json({ error: { message } }, { status });
}

export async function session(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return token ? verifyAuthToken(token).catch(() => null) : null;
}

export async function categoryFor(id: string) {
  return (await readDataset('categories')).find(c => c.category_id === id);
}

export function workflowOf(row: Pick<Grievance, 'id' | 'workflow'>) {
  return decryptWorkflow((row.workflow ?? {}) as Prisma.JsonObject, row.id);
}

export function protectedWorkflowOf(row: Pick<Grievance, 'id' | 'workflow'>) {
  return workflowOf(row);
}

const statuses = {
  RECEIVED: 'Received', PENDING_REVIEW: 'Received', ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved', CLOSED: 'Closed', REOPENED: 'Reopened',
};

export async function caseView(row: Grievance, full = true) {
  const category = await categoryFor(row.categoryId);
  const hideLocation = !full && (row.identityHiding || row.sensitive);
  const workflow = full ? protectedWorkflowOf(row) : {};
  return {
    ...workflow,
    partial_closure: full ? workflow.partial_closure : undefined,
    grievance_id: row.id, category_id: row.categoryId, department_id: row.departmentId,
    category: category?.category ?? row.categoryId, subcategory: category?.subcategory ?? '',
    complaint_text: full ? row.descriptionMasked : '',
    broad_location_taluka: hideLocation ? '' : row.taluka,
    broad_location_locality: hideLocation ? '' : row.locality,
    landmark: full ? readLandmark(row) : undefined,
    submission_date: row.submittedAt.toISOString().slice(0, 10),
    status: statuses[row.status], priority: row.priority, language: row.language,
    sla_days: Math.round((+row.dueAt - +row.submittedAt) / 86400000),
    sensitive: row.sensitive, identity_hiding: row.identityHiding || row.protectedFiling,
    assigned_officer: row.assignee ?? category?.default_assignee.replace(/\s*\(Demo\)/gi, ''),
    incident_id: full ? row.incidentId : undefined,
    ai_confidence: row.confidence ?? undefined, ai_rationale: row.gateReason,
    data_origin: 'PORTAL', ai_auto_closed: false,
    resolution_text: full ? workflow.resolution_text ?? '' : '',
    resolution_date: full ? workflow.resolution_date ?? null : null,
    resolution_actor: full ? workflow.resolution_actor ?? 'NOT_RESOLVED' : '',
    citizen_feedback: full ? workflow.citizen_feedback ?? '' : '',
  };
}
