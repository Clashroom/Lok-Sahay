import { NextResponse } from 'next/server';
import { parseCsvBoolean, readDataset } from '../../../lib/datasets';

export async function GET() {
  try {
    const rows = await readDataset('categories');
    const categories = rows.map((row) => ({
      category_id: row.category_id,
      category: row.category,
      subcategory: row.subcategory,
      responsible_department_id: row.responsible_department_id,
      responsible_department: row.responsible_department,
      default_assignee: row.default_assignee.replace(/\s*\(Demo\)/gi, ''),
      sla_days: Number(row.sla_days),
      sensitive: parseCsvBoolean(row.sensitive),
      identity_hiding: parseCsvBoolean(row.identity_hiding),
      default_priority: row.default_priority,
      auto_resolution_allowed: parseCsvBoolean(row.auto_resolution_allowed),
      policy_note: row.policy_note,
    }));
    return NextResponse.json({ data: categories });
  } catch {
    return NextResponse.json(
      { error: { code: 'DATA_UNAVAILABLE', message: 'Category data is unavailable' } },
      { status: 500 },
    );
  }
}