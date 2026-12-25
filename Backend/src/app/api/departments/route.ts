import { NextResponse } from 'next/server';
import { parseCsvBoolean, readDataset } from '../../../lib/datasets';

export async function GET() {
  try {
    const rows = await readDataset('departments');
    const departments = rows.map((row) => ({
      department_id: row.department_id,
      department_name: row.department_name,
      service_scope: row.service_scope,
      jurisdiction_type: row.jurisdiction_type,
      jurisdiction_mapping: row.jurisdiction_mapping,
      contact_email_demo: row.contact_email_demo,
      mock_webhook_id: row.mock_webhook_id,
      contact_channel: row.contact_channel,
      is_real_contact: parseCsvBoolean(row.is_real_contact),
      notes: row.notes,
    }));
    return NextResponse.json({ data: departments });
  } catch {
    return NextResponse.json(
      { error: { code: 'DATA_UNAVAILABLE', message: 'Department data is unavailable' } },
      { status: 500 },
    );
  }
}