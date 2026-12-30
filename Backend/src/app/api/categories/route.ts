import { NextRequest, NextResponse } from 'next/server';
import { policyCategories, policyDirectory } from '@/lib/datasets';
import { activePolicy } from '@/lib/livePolicy';

export async function GET(request: NextRequest) {
  try {
    const s = await activePolicy();
    const taluka = request?.nextUrl.searchParams.get('taluka') ?? '';
    const data = request?.nextUrl.searchParams.get('include') === 'departments'
      ? await policyDirectory(s, taluka) : await policyCategories(s, taluka);
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: { message: 'Category data is unavailable' } }, { status: 503 });
  }
}
