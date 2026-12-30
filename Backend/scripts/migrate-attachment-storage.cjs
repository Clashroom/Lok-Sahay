require('@next/env').loadEnvConfig(process.cwd(), true);
require('./register-ts.cjs');

const { prisma } = require('../src/lib/db.ts');
const {
  attachmentStorageKey,
  readAttachmentBlob,
  writeAttachmentBlob,
} = require('../src/lib/attachmentStorage.ts');

async function migrate() {
  let migrated = 0;
  while (true) {
    const rows = await prisma.attachment.findMany({
      where: { storageKey: null },
      orderBy: { id: 'asc' },
      take: 100,
      select: { id: true, content: true },
    });
    if (!rows.length) break;

    for (const row of rows) {
      if (!row.content) {
        throw new Error(`Attachment ${row.id} has no content or storage key.`);
      }
      const key = attachmentStorageKey(row.id);
      const encrypted = Buffer.from(row.content);
      try {
        await writeAttachmentBlob(key, encrypted);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const existing = await readAttachmentBlob(key);
        if (!existing.equals(encrypted)) {
          throw new Error(`Existing local blob for attachment ${row.id} does not match PostgreSQL.`);
        }
      }

      const updated = await prisma.attachment.updateMany({
        where: { id: row.id, storageKey: null },
        data: { storageKey: key, content: null },
      });
      if (updated.count !== 1) {
        const current = await prisma.attachment.findUnique({
          where: { id: row.id },
          select: { storageKey: true },
        });
        if (current?.storageKey !== key) {
          throw new Error(`Attachment ${row.id} changed during migration.`);
        }
      }
      migrated++;
    }
  }
  console.log(`Moved ${migrated} attachment(s) to local encrypted storage.`);
}

migrate().catch(error => {
  console.error('Attachment storage migration failed.', error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
