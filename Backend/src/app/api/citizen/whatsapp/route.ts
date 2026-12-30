import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { failure, session } from '@/lib/portal';
import { createPairingLink, whatsappEnabled, updatesEnabled } from '@/lib/whatsapp';

async function manage(request: NextRequest) {
  const user = await session(request);
  if (user?.role !== 'citizen' || !user.phone_hash) return failure('Citizen sign-in required', 403);
  const enabled = whatsappEnabled();
  const respond = (data: object) => NextResponse.json({ data: { enabled, updates: updatesEnabled(), ...data } },
    { headers: { 'Cache-Control': 'private, no-store' } });
  try {
    const citizen = await prisma.citizen.findUnique({
      where: { phoneHash: user.phone_hash }, select: { id: true, whatsapp: { select: { linkedAt: true, updatesEnabled: true } } },
    });
    if (!citizen) return failure('Citizen account unavailable', 404);
    const linked = !!citizen.whatsapp?.linkedAt;
    if (request.method === 'DELETE') {
      await prisma.whatsAppLink.deleteMany({ where: { citizenId: citizen.id } });
      return respond({ linked: false });
    }
    if (request.method === 'POST' && enabled && !linked) return respond({ linked, ...await createPairingLink(citizen.id) });
    return respond({ linked, enabled: enabled || linked, updates: updatesEnabled() && (!linked || citizen.whatsapp?.updatesEnabled) });
  } catch {
    return failure('WhatsApp connection unavailable. Please try again.');
  }
}

export { manage as GET, manage as POST, manage as DELETE };
