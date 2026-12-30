import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { digest, identitySchema } from '@/lib/citizenAuth';
import { sendTelegram } from '@/lib/telegram';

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
    const { chatId, challenge } = await prisma.$transaction(async tx => {
      const citizen = await tx.citizen.upsert({
        where: { phoneHash: hash },
        update: { phoneMasked: masked },
        create: { phoneHash: hash, phoneMasked: masked },
        include: { telegram: true },
      });
      const chatId = citizen.telegram?.chatId;
      if (chatId && await tx.citizenOtp.findFirst({ where: {
        citizenId: citizen.id, createdAt: { gt: new Date(Date.now() - 30000) },
      } })) return { chatId, challenge: null };
      await tx.citizenOtp.deleteMany({ where: { citizenId: citizen.id } });
      const challenge = await tx.citizenOtp.create({ data: {
        citizenId: citizen.id, codeHash: digest(hash + ':' + code),
        expiresAt: new Date(Date.now() + 300000),
      } });
      return { chatId, challenge };
    });
    if (!challenge) return NextResponse.json({ error: { message: 'Wait 30 seconds before requesting another OTP.' } }, { status: 429 });
    if (chatId) {
      try {
        await sendTelegram(chatId, 'Lok Sahay demo sign-in code: ' + code + '\nValid for 5 minutes. Do not share this code.');
      } catch {
        await prisma.citizenOtp.deleteMany({ where: { id: challenge.id } });
        return NextResponse.json({ error: { message: 'Could not send the code to Telegram. Please retry.' } }, { status: 503 });
      }
      return NextResponse.json({ data: { sent: true, expiresInSeconds: 300, channel: 'telegram' } });
    }
  } catch {
    return NextResponse.json({ error: { message: 'OTP database unavailable' } }, { status: 503 });
  }
  console.info(`[LOCAL OTP] ${masked}: ${code} (5 minutes)`);
  return NextResponse.json({ data: { sent: true, expiresInSeconds: 300, channel: 'terminal' } });
}
