import { NextResponse } from 'next/server';
import { getPublicCivicPulse } from '@/lib/publicCivicPulse';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getPublicCivicPulse();
    return NextResponse.json(
      { data },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=60',
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'CIVIC_PULSE_UNAVAILABLE',
          message: 'Unable to load civic updates.',
          retryable: true,
        },
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
