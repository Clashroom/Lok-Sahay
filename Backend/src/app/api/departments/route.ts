import { NextResponse } from 'next/server';
import { policyDepartments, readDataset } from '../../../lib/datasets';

export async function GET() {
  try {
    const rows = await readDataset('departments');
    return NextResponse.json({ data: policyDepartments(rows) });
  } catch {
    return NextResponse.json(
      { error: { code: 'DATA_UNAVAILABLE', message: 'Department data is unavailable' } },
      { status: 500 },
    );
  }
}
