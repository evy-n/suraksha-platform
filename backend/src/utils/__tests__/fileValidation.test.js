// Run with: node --test src/utils/__tests__/fileValidation.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateFile, sha256, MAX_FILE_SIZE_BYTES } = require('../fileValidation');

test('accepts a genuinely valid PDF (correct magic bytes, allowed MIME, reasonable size)', () => {
  const buffer = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(100)]);
  const result = validateFile({ buffer, mimeType: 'application/pdf', fileName: 'policy.pdf', sizeBytes: buffer.length });
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('rejects a file exceeding the max size', () => {
  const result = validateFile({ buffer: Buffer.alloc(10), mimeType: 'application/pdf', fileName: 'huge.pdf', sizeBytes: MAX_FILE_SIZE_BYTES + 1 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => /exceeds/i.test(e)));
});

test('rejects a disallowed MIME type', () => {
  const result = validateFile({ buffer: Buffer.alloc(10), mimeType: 'application/x-msdownload', fileName: 'thing.bin', sizeBytes: 10 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => /not in the allowed list/i.test(e)));
});

test('rejects a dangerous file extension even if the MIME type claims something else', () => {
  const result = validateFile({ buffer: Buffer.alloc(10), mimeType: 'application/pdf', fileName: 'invoice.exe', sizeBytes: 10 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => /extension/i.test(e)));
});

test('THE KEY CHECK: rejects a file whose actual bytes do not match its claimed MIME type (mislabeled/malicious upload)', () => {
  // An executable's real magic bytes (MZ header) claiming to be a PDF —
  // this is exactly the "rename evil.exe to report.pdf" attack.
  const exeBytes = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // "MZ" - real Windows PE header
  const result = validateFile({ buffer: exeBytes, mimeType: 'application/pdf', fileName: 'report.pdf', sizeBytes: exeBytes.length });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => /does not match its claimed MIME type/i.test(e)));
});

test('accepts a genuinely valid PNG and JPEG by their real magic bytes', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(20)]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]);
  assert.equal(validateFile({ buffer: png, mimeType: 'image/png', fileName: 'x.png', sizeBytes: png.length }).valid, true);
  assert.equal(validateFile({ buffer: jpeg, mimeType: 'image/jpeg', fileName: 'x.jpg', sizeBytes: jpeg.length }).valid, true);
});

test('rejects an empty or unknown-size file', () => {
  const result = validateFile({ buffer: Buffer.alloc(0), mimeType: 'application/pdf', fileName: 'empty.pdf', sizeBytes: 0 });
  assert.equal(result.valid, false);
});

test('sha256 checksum is deterministic and changes when content changes', () => {
  const a = sha256(Buffer.from('hello'));
  const b = sha256(Buffer.from('hello'));
  const c = sha256(Buffer.from('hello!'));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.length, 64); // hex-encoded SHA-256 is always 64 chars
});
