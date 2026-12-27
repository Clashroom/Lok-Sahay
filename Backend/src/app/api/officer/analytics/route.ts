import { NextRequest, NextResponse } from 'next/server';
import { staffCaseScope } from '@/lib/caseAccess';
import { prisma } from '@/lib/db';
import { loadScopedHotspotAnalytics } from '@/lib/incidentAnalytics';
import { failure, session } from '@/lib/portal';

/**
 * P3-03: Scoped incident hotspot analytics (Asia/Kolkata complete calendar days).
 * Excludes protected, ineligible, demo-only, and cross-department cases BEFORE aggregation.
 */
export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const report = await loadScopedHotspotAnalytics(scope.where as Record<string, unknown>);
    return NextResponse.json(
      { data: report },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Could not load hotspot analytics');
  }
}
