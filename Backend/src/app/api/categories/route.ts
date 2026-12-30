import { NextRequest, NextResponse } from 'next/server';
import { activePolicy, categoryRows, evaluatePolicy } from '@/lib/livePolicy';

export async function GET(request: NextRequest) {
  try {
    const s = await activePolicy();
    const taluka = request?.nextUrl.searchParams.get('taluka') ?? '';
    const categories = (await categoryRows(s)).map(row => {
      const p = evaluatePolicy(s, row, taluka, new Date());
      return {
        category_id: row.category_id, category: row.category, subcategory: row.subcategory,
        responsible_department_id: p.departmentId, responsible_department: p.department,
        default_assignee: p.owner.replace(/\s*\(Demo\)/gi, ''), sla_days: p.slaDays,
        sensitive: row.sensitive === 'True', identity_hiding: p.protect,
        default_priority: row.default_priority, auto_resolution_allowed: !p.review,
        policy_note: p.review ? 'Human review required' : row.policy_note,
        policy_version: p.version, questions: p.questions, evidence_mode: p.evidence, escalation_hours: p.hours,
      };
    });
    return NextResponse.json({ data: categories }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: { message: 'Category data is unavailable' } }, { status: 503 });
  }
}
