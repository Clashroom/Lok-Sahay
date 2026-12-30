import { NextResponse } from 'next/server';
import { z } from 'zod';
import { maskFields, privateIssue } from '@/lib/intakeSafety';
import { restrictedCategory } from '@/lib/telemetry/privacy';
import { failure } from '@/lib/portal';
import { screenedLocation } from '@/lib/datasets';

const schema = z.object({
  description: z.string().max(5000), taluka: z.string().max(100), locality: z.string().max(100),
  landmark: z.string().max(300), categoryId: z.string().max(64),
});

// Preview only. Final submission independently screens the original fields again.
export async function POST(request: Request) {
  const result = schema.safeParse(await request.json().catch(() => null));
  if (!result.success) return failure('Invalid draft', 400);
  const input = result.data;
  const raw = [input.description, input.taluka, input.locality, input.landmark];
  const { fields, unavailable } = await maskFields(raw);
  if (!unavailable) [fields[1], fields[2]] = await screenedLocation(input.taluka, input.locality, fields);
  const changed = !unavailable && fields.some((field, index) => field !== raw[index]);
  const [description, taluka, locality, landmark] = fields;
  return NextResponse.json({ data: { description, taluka, locality, landmark, changed, unavailable,
    protectedFiling: raw.some(privateIssue) || await restrictedCategory(input.categoryId),
  } }, { headers: { 'Cache-Control': 'no-store' } });
}
