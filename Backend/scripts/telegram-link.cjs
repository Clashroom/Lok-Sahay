// Local operator only: never let an unauthenticated visitor choose a chat by Aadhaar.
const { createInterface } = require('node:readline/promises');
require('./register-ts.cjs');
process.env.NODE_ENV = 'development';
require('@next/env').loadEnvConfig(process.cwd(), true);
const { prisma } = require('../src/lib/db.ts');
const { identitySchema } = require('../src/lib/citizenAuth.ts');
const { createPairingLink } = require('../src/lib/telegram.ts');

async function main() {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  const aadhaar = await input.question('Fictional demo Aadhaar (12 digits): ');
  input.close();
  const identity = identitySchema.safeParse({ aadhaar });
  if (!identity.success) throw Error('Invalid demo ID');
  const citizen = await prisma.citizen.findUnique({
    where: { phoneHash: identity.data.hash }, select: { id: true, telegram: true },
  });
  if (!citizen) return console.log('Request a local OTP first to create this demo account.');
  if (process.argv.includes('--unlink')) {
    await prisma.telegramLink.deleteMany({ where: { citizenId: citizen.id } });
    return console.log('Telegram disconnected. Local OTP output restored.');
  }
  if (citizen.telegram?.chatId) return console.log('Already linked. Use --unlink before changing chats.');
  const { url } = await createPairingLink(citizen.id);
  console.log('Private one-time link (expires in 1 hour). Open and press Start with the backend running:');
  console.log(url);
}

main().catch(() => {
  console.error('Link setup failed. Check the demo ID, database and Telegram bot configuration.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
