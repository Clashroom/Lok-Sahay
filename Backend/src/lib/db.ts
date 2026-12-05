import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { lokSahayPrisma?: PrismaClient };

export const prisma = globalForPrisma.lokSahayPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.lokSahayPrisma = prisma;
}
