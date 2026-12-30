import type { NextRequest } from 'next/server';
import { executeGrievanceAction } from '@/lib/grievanceAction';

export async function POST(request: NextRequest) {
  return executeGrievanceAction(request, await request.json().catch(() => null));
}
