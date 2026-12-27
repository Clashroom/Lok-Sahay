export type EvidenceValidation = { ok: true } | { ok: false; message: string };

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

export function validateEvidenceContent(fileName: string, content: Uint8Array): EvidenceValidation {
  const bytes = Buffer.from(content);
  if (!bytes.length) return { ok: false, message: 'Evidence file is empty.' };
  const extension = fileName.toLowerCase().split('.').pop() ?? '';

  if (['jpg', 'jpeg'].includes(extension)) {
    if (!startsWith(bytes, [0xff, 0xd8, 0xff])) return { ok: false, message: 'JPEG file content is invalid.' };
  } else if (extension === 'png') {
    if (!startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return { ok: false, message: 'PNG file content is invalid.' };
    }
  } else if (extension === 'gif') {
    if (!startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { ok: false, message: 'GIF file content is invalid.' };
  } else if (extension === 'webp') {
    if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF' ||
        bytes.subarray(8, 12).toString('ascii') !== 'WEBP') {
      return { ok: false, message: 'WebP file content is invalid.' };
    }
  } else if (extension === 'pdf') {
    if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { ok: false, message: 'PDF file content is invalid.' };
  } else if (extension === 'doc') {
    if (!startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      return { ok: false, message: 'DOC file content is invalid.' };
    }
  } else if (extension === 'docx') {
    if (!startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
      return { ok: false, message: 'DOCX file content is invalid.' };
    }
  } else if (extension === 'txt') {
    if (bytes.includes(0)) return { ok: false, message: 'Binary content is not allowed in text evidence.' };
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { return { ok: false, message: 'Text evidence must use valid UTF-8.' }; }
  } else {
    return { ok: false, message: 'Unsupported evidence file type.' };
  }

  return { ok: true };
}
