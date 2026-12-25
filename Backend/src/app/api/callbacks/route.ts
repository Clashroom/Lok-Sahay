import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { failure } from '@/lib/portal';

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  topic: z.string().trim().max(2000),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Invalid callback details', 400);
  try {
    const data = await prisma.callback.create({
      data: { ...parsed.data, notifications: { create: { action: 'CALLBACK_REQUEST', delivery: initialDelivery() } } },
      select: { id: true },
    });
    return NextResponse.json({ data }, { status: 201 });
  } catch {
    return failure('Could not save callback request');
  }
}
