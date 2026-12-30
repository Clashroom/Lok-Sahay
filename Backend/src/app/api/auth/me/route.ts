import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../../../../lib/authJwt';
import { prisma } from '../../../../lib/db';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ data: { user: null } });

  try {
    const { phone_hash: _hash, ...user } = await verifyAuthToken(token);
    if (user.role === 'officer' || user.role === 'admin') {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { staffLevel: true, departmentId: true, displayName: true, role: true },
      });
      if (!dbUser || dbUser.role.toLowerCase() !== user.role) {
        return NextResponse.json({ data: { user: null } });
      }
      return NextResponse.json({
        data: {
          user: {
            ...user,
            display_name: dbUser.displayName,
            department_id: dbUser.departmentId,
            staff_level: dbUser.staffLevel,
          },
        },
      });
    }
    return NextResponse.json({ data: { user } });
  } catch {
    return NextResponse.json({ data: { user: null } });
  }
}
