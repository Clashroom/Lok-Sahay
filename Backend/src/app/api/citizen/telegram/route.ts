import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { createPairingLink } from '@/lib/telegram';

async function manage(request: NextRequest) {
  const user = await session(request);
  if (user?.role !== 'citizen' || !user.phone_hash) return failure('Citizen sign-in required', 403);
  const enabled = process.env.NODE_ENV === 'development' && !!process.env.TELEGRAM_BOT_TOKEN;
  const respond = (data: object) => NextResponse.json({ data: { enabled, ...data } },
    { headers: { 'Cache-Control': 'private, no-store' } });
  if (!enabled) return respond({});
  try {
    const citizen = await prisma.citizen.findUnique({
      where: { phoneHash: user.phone_hash }, select: { id: true, telegram: { select: { linkedAt: true } } },
    });
    if (!citizen) return failure('Citizen account unavailable', 404);
    const linked = !!citizen.telegram?.linkedAt;
    if (request.method === 'DELETE') {
      await prisma.telegramLink.deleteMany({ where: { citizenId: citizen.id } });
      return respond({ linked: false });
    }
    if (request.method === 'POST' && !linked) return respond({ linked, ...await createPairingLink(citizen.id) });
    return respond({ linked });
  } catch {
    return failure('Telegram connection unavailable. Please try again.');
  }
}

export { manage as GET, manage as POST, manage as DELETE };
