import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../../../lib/db';
import { createDemoOtp, hashOtp, normalizeIndianPhone, maskPhone, hashPhone } from '../../../../../lib/citizenAuth';

const schema = z.object({ phone: z.string().trim().min(10).max(16) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'A valid phone number is required' } }, { status: 400 });
  }

  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) {
    return NextResponse.json({ error: { code: 'INVALID_PHONE', message: 'Enter a valid Indian mobile number' } }, { status: 400 });
  }

  let demoOtp = createDemoOtp(phone);
  try {
    const citizen = await prisma.citizen.upsert({
      where: { phoneHash: hashPhone(phone) },
      update: { phoneMasked: maskPhone(phone) },
      create: { phoneHash: hashPhone(phone), phoneMasked: maskPhone(phone) },
    });
    await prisma.citizenOtp.deleteMany({ where: { citizenId: citizen.id, consumed: false } });
    await prisma.citizenOtp.create({
      data: { citizenId: citizen.id, codeHash: hashOtp(demoOtp), expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
    });
  } catch {
    // Local demo fallback uses the in-memory OTP challenge.
  }

  console.log(`[DEMO OTP] ${maskPhone(phone)}: ${demoOtp}`);

  return NextResponse.json({
    data: { sent: true, expiresInSeconds: 300, demoOtp },
  });
}
