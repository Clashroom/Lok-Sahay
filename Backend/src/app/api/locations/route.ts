import { NextResponse } from 'next/server';
import { readDataset } from '../../../lib/datasets';

export async function GET() {
  try {
    const rows = await readDataset('history');
    const localitiesByTaluka: Record<string, Set<string>> = {};
    for (const row of rows) {
      const taluka = row.broad_location_taluka?.trim();
      const locality = row.broad_location_locality?.trim();
      if (!taluka || !locality) continue;
      localitiesByTaluka[taluka] ??= new Set<string>();
      localitiesByTaluka[taluka].add(locality);
    }
    const talukas = Object.keys(localitiesByTaluka).sort((a, b) => a.localeCompare(b));
    return NextResponse.json({
      data: {
        talukas,
        localitiesByTaluka: Object.fromEntries(
          talukas.map((taluka) => [taluka, [...localitiesByTaluka[taluka]].sort((a, b) => a.localeCompare(b))]),
        ),
      },
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'DATA_UNAVAILABLE', message: 'Location data is unavailable' } },
      { status: 500 },
    );
  }
}