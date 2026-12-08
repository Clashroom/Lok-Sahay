import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('demo', 12);
  const accounts = [
    ['OFF-NANDED-01', 'Er. S. Deshmukh (Duty Officer - Water Supply)', 'OFFICER', 'D002'],
    ['PMC-JE-1042', 'Er. A. Kulkarni (Duty Officer - PWD)', 'OFFICER', 'D001'],
    ['ADM-NANDED-01', 'District Grievance Nodal Admin', 'ADMIN', 'D020'],
  ];

  for (const [id, displayName, role, departmentId] of accounts) {
    await prisma.user.upsert({
      where: { id },
      update: { displayName, role, departmentId, passwordHash },
      create: { id, displayName, role, departmentId, passwordHash },
    });
  }

  console.log(`Seeded ${accounts.length} demo staff accounts`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
