const assert = require('node:assert/strict');
const { test } = require('node:test');
require('./register-ts.cjs');

process.env.NODE_ENV = 'development';
process.env.AUTH_JWT_SECRET = 'phase-one-test-secret-phase-one-test-secret';

test('PII masking covers Indian phone, Aadhaar, email and address patterns', () => {
  const { maskSensitiveText } = require('../src/lib/intakeSafety.ts');
  const masked = maskSensitiveText(
    'My email is citizen@example.com, phone 9876543210, Aadhaar 1234 5678 9012, address Flat 12 Station Road'
  );
  assert.match(masked, /\[EMAIL\]/);
  assert.match(masked, /\[PHONE\]/);
  assert.match(masked, /\[AADHAAR\]/);
  assert.match(masked, /\[ADDRESS\]/);
  assert.doesNotMatch(masked, /citizen@example\.com|9876543210|1234 5678 9012/);
});

test('workflow follow-up text is authenticated and round-trips', () => {
  const { encryptWorkflow, decryptWorkflow } = require('../src/lib/protectedWorkflow.ts');
  const ticketId = 'GRV26A00001';
  const workflow = {
    partial_closure: 'A private repair note',
    resolution_text: 'Citizen details were verified',
    closure_feedback: { comment: 'Repair is complete', resolved: true },
    rating_feedback: { comment: 'Good response', score: 8 },
    timeline_events: [{ id: 'event-1', detail: 'Sensitive follow-up detail' }],
  };
  const encrypted = encryptWorkflow(workflow, ticketId);
  assert.notEqual(JSON.stringify(encrypted), JSON.stringify(workflow));
  assert.equal(decryptWorkflow(encrypted, ticketId).partial_closure, workflow.partial_closure);
  assert.equal(decryptWorkflow(encrypted, ticketId).resolution_text, workflow.resolution_text);
  assert.equal(decryptWorkflow(encrypted, ticketId).closure_feedback.comment, 'Repair is complete');
  assert.equal(decryptWorkflow(encrypted, ticketId).timeline_events[0].detail, 'Sensitive follow-up detail');
});

test('tampering workflow ciphertext fails integrity verification', () => {
  const { encryptWorkflow, decryptWorkflow } = require('../src/lib/protectedWorkflow.ts');
  const encrypted = encryptWorkflow({ resolution_text: 'Original resolution' }, 'GRV26A00002');
  const prefix = 'lsenc:';
  assert.ok(encrypted.resolution_text.startsWith(prefix));
  const bytes = Buffer.from(encrypted.resolution_text.slice(prefix.length), 'base64');
  bytes[bytes.length - 1] ^= 0x01;
  const tampered = prefix + bytes.toString('base64');
  assert.notEqual(tampered, encrypted.resolution_text);
  assert.match(decryptWorkflow({ resolution_text: tampered }, 'GRV26A00002').resolution_text,
    /WITHHELD/);
});

test('evidence validation rejects mismatched and executable content', () => {
  const { validateEvidenceContent } = require('../src/lib/evidenceValidation.ts');
  assert.equal(validateEvidenceContent('photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0x00])).ok, true);
  assert.equal(validateEvidenceContent('photo.jpg', Buffer.from('not a jpeg')).ok, false);
  assert.equal(validateEvidenceContent('malware.exe', Buffer.from('MZ')).ok, false);
  assert.equal(validateEvidenceContent('report.txt', Buffer.from([0x00, 0x01, 0x02])).ok, false);
  assert.equal(validateEvidenceContent('report.txt', Buffer.from('A valid UTF-8 complaint note')).ok, true);
});
