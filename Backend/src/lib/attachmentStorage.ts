import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

function storageRoot() {
  const configured = process.env.LOK_ATTACHMENT_STORAGE_PATH;
  return configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), 'data', 'attachments');
}

function storagePath(key: string) {
  if (!/^[\w-]+\.blob$/.test(key)) throw new Error('Invalid attachment storage key.');
  return path.join(storageRoot(), key);
}

export function attachmentStorageKey(id: string) {
  if (!/^[\w-]+$/.test(id)) throw new Error('Invalid attachment ID.');
  return `${id}.blob`;
}

export async function writeAttachmentBlob(key: string, bytes: Uint8Array) {
  const destination = storagePath(key);
  await mkdir(storageRoot(), { recursive: true });
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    await link(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function readAttachmentBlob(key: string) {
  return readFile(storagePath(key));
}

export async function deleteAttachmentBlob(key: string) {
  await rm(storagePath(key), { force: true });
}
