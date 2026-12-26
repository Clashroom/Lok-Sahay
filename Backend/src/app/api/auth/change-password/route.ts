import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { failure, recordEvent, session } from '@/lib/portal';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') {
    return failure('Staff session required', 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure('Request body must be valid JSON', 400);
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid password payload';
    return failure(firstIssue, 400);
  }

  const { currentPassword, newPassword } = parsed.data;
  if (currentPassword === newPassword) {
    return failure('New password must be different from your current password.', 400);
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: user.id },
    });
    if (!account) {
      return failure('Account not found', 404);
    }

    const matches = await bcrypt.compare(currentPassword, account.passwordHash);
    if (!matches) {
      return failure('Current password is incorrect.', 401);
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await recordEvent(
        tx,
        user.id,
        user.role,
        'PASSWORD_CHANGED',
        user.id,
        'Staff account password updated.',
        'auth'
      );
    });

    return NextResponse.json({ data: { changed: true } });
  } catch {
    return failure('Could not update password. Please retry.');
  }
}
