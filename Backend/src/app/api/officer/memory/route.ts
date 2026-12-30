import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { memoryAgent } from '@/lib/caseAgents';
import { readLandmark } from '@/lib/dataProtection';
import { describeRepairHistory } from '@/lib/recurrence';
import { restricted, staffCaseScope } from '@/lib/caseAccess';
import { recordAgentResult, withTrace } from '@/lib/telemetry/tracing';
import { summarizeCaseEvidence } from '@/lib/telemetry/caseEvidence';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return failure('Ticket ID required', 400);
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const row = await prisma.grievance.findFirst({ where: { id, ...scope.where } });
    if (!row) return failure('Ticket not found', 404);
    if (restricted(row)) {
      return NextResponse.json({
        data: {
          matches: [],
          restricted: true,
          empty_message: 'No reliable previous repair found.',
          retrieval_mode: 'suppressed-protected',
        },
      });
    }
    return await withTrace('memory-agent', request, { knownDetails: { categoryId: row.categoryId } }, async () => {
      const memory = await memoryAgent(row, { scope: scope.where });
      const matches = memory?.matches ?? [];
      const analysis = memory ? describeRepairHistory({
        id: row.id, incidentId: row.incidentId, submittedAt: row.submittedAt,
        categoryId: row.categoryId, departmentId: row.departmentId,
        taluka: row.taluka, locality: row.locality, landmark: readLandmark(row),
        description: row.descriptionMasked,
      }, memory) : undefined;
      recordAgentResult(matches.length, 'matches');
      await summarizeCaseEvidence({
        kind: 'memory',
        matchCount: matches.length,
        verifiedFixCount: matches.filter(match => match.verified_fix).length,
        topScore: matches.length ? Math.max(...matches.map(match => match.similarity_score)) : null,
      }, request.signal);
      return NextResponse.json({
        data: {
          matches,
          analysis,
          retrieval_mode: matches[0]?.retrieval_mode ?? 'lexical-multilingual-fallback',
          empty_message: matches.length || analysis ? undefined : 'No reliable previous repair found.',
          operational_count: matches.filter(m => m.source_kind === 'Operational').length,
          demo_count: matches.filter(m => m.source_kind === 'Demo').length,
        },
      });
    }, Date.now());
  } catch {
    return failure('Similar cases unavailable');
  }
}
