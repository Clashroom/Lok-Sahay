import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure } from '@/lib/portal';
import { grantReceipt, matchesReceipt, receiptCookie } from '@/lib/privateReceipt';

const input = z.object({ id: z.string().trim().min(1).max(64).toUpperCase(), receipt: z.string().trim().max(128) });
// Bounded per-ticket limiter for the single-process demo. Never key this by the secret.
const attempts = new Map<string, { count: number; until: number }>();

export function DELETE() {
  const response = NextResponse.json({ data: { cleared: true } });
  response.cookies.set(receiptCookie, '', { path: '/api', httpOnly: true, maxAge: 0 });
  return response;
}

export async function POST(request: NextRequest) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Ticket ID and private receipt required', 400);
  const { id, receipt } = parsed.data;
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const bucket = attempts.get(id) ?? { count: 0, until: now + 60000 };
  if (bucket.count >= 5 || (!attempts.has(id) && attempts.size >= 4096)) {
    return failure('Too many attempts. Try again in one minute.', 429);
  }
  bucket.count++;
  attempts.set(id, bucket);
  try {
    const row = await prisma.grievance.findFirst({ where: { id, protectedFiling: true }, select: { trackingCodeHash: true } });
    const verifier = row?.trackingCodeHash ?? null;
    if (!matchesReceipt(receipt, verifier) || !verifier) return failure('Invalid ticket or receipt', 404);
    const response = NextResponse.json({ data: { id } }, { headers: { 'Cache-Control': 'no-store' } });
    await grantReceipt(response, id, verifier);
    attempts.delete(id);
    return response;
  } catch { return failure('Private tracking unavailable'); }
}
