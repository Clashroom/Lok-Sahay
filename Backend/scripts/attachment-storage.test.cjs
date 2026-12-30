const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

process.env.NODE_ENV = 'development';
process.env.AUTH_JWT_SECRET = 'attachment-storage-test-secret-long-enough';
const root = mkdtempSync(path.join(tmpdir(), 'lok-sahay-attachments-'));
process.env.LOK_ATTACHMENT_STORAGE_PATH = root;
require('./register-ts.cjs');

const storage = require('../src/lib/attachmentStorage.ts');
const { encryptField } = require('../src/lib/dataProtection.ts');
const { resolutionProblem } = require('../src/lib/policyEvidence.ts');

test('local attachment blobs can be written, read, and physically deleted', async t => {
  const key = storage.attachmentStorageKey('attachment-test');
  const bytes = Buffer.from('encrypted-test-bytes');
  t.after(() => rmSync(root, { recursive: true, force: true }));

  await storage.writeAttachmentBlob(key, bytes);
  assert.deepEqual(await storage.readAttachmentBlob(key), bytes);
  await assert.rejects(storage.writeAttachmentBlob(key, Buffer.from('duplicate')), {
    code: 'EEXIST',
  });
  await storage.deleteAttachmentBlob(key);
  await assert.rejects(storage.readAttachmentBlob(key), { code: 'ENOENT' });
  assert.throws(() => storage.attachmentStorageKey('../escape'), /Invalid attachment ID/);
});

test('before-after resolution requires two distinct image contents', async t => {
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = 'resolution-photo-test';
  let attachments = [];
  const tx = { attachment: { findMany: async () => attachments } };
  const addPhoto = async (fileId, bytes) => {
    const storageKey = storage.attachmentStorageKey(fileId);
    await storage.writeAttachmentBlob(
      storageKey,
      encryptField(bytes, `${id}:file:${fileId}`),
    );
    attachments.push({
      id: fileId,
      grievanceId: id,
      name: `officer-${fileId}.jpg`,
      storageKey,
      content: null,
    });
  };
  const workflow = { evidence_mode: 'before_after' };

  await addPhoto('before-photo', Buffer.from('before'));
  assert.match(await resolutionProblem(tx, id, workflow, 'Repaired'), /distinct before and after/);
  await addPhoto('duplicate-photo', Buffer.from('before'));
  assert.match(await resolutionProblem(tx, id, workflow, 'Repaired'), /distinct before and after/);
  await addPhoto('after-photo', Buffer.from('after'));
  assert.equal(await resolutionProblem(tx, id, workflow, 'Repaired'), undefined);
});
