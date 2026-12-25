import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { digest, identitySchema } from '@/lib/citizenAuth';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: { message: 'Local OTP is disabled' } }, { status: 403 });
  }
  const parsed = identitySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { message: 'Invalid citizen identifier' } }, { status: 400 });
  }
  const { hash, masked } = parsed.data;
  const code = String(randomInt(100000, 1000000));
  try {
    await prisma.$transaction(async tx => {
      const citizen = await tx.citizen.upsert({
        where: { phoneHash: hash },
        update: { phoneMasked: masked },
        create: { phoneHash: hash, phoneMasked: masked },
      });
      await tx.citizenOtp.deleteMany({ where: { citizenId: citizen.id } });
      await tx.citizenOtp.create({ data: {
        citizenId: citizen.id, codeHash: digest(hash + ':' + code),
        expiresAt: new Date(Date.now() + 300000),
      } });
    });
  } catch {
    return NextResponse.json({ error: { message: 'OTP database unavailable' } }, { status: 503 });
  }
  console.info(`[LOCAL OTP] ${masked}: ${code} (5 minutes)`);
  return NextResponse.json({ data: { sent: true, expiresInSeconds: 300 } });
}
