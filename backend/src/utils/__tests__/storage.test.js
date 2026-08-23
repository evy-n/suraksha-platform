// Run with: node --test src/utils/__tests__/storage.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Use a throwaway directory for this test run so it never touches
// real evidence storage and cleans up after itself.
process.env.EVIDENCE_STORAGE_PATH = path.join(__dirname, '.tmp-storage-test');
delete require.cache[require.resolve('../storage')];
const { putObject, getObject, deleteObject, STORAGE_ROOT } = require('../storage');

test.after(() => {
  fs.rmSync(STORAGE_ROOT, { recursive: true, force: true });
});

test('putObject then getObject round-trips the exact same bytes', async () => {
  const original = Buffer.from('evidence file contents');
  const key = await putObject(original, 'evidence.txt');
  const readBack = await getObject(key);
  assert.ok(readBack.equals(original));
});

test('putObject generates a unique key even for the same filename twice', async () => {
  const key1 = await putObject(Buffer.from('v1'), 'same-name.txt');
  const key2 = await putObject(Buffer.from('v2'), 'same-name.txt');
  assert.notEqual(key1, key2);
});

test('SECURITY: getObject rejects a path-traversal key (cannot escape the storage root)', async () => {
  await assert.rejects(() => getObject('../../../etc/passwd'), /Invalid storage key/);
  await assert.rejects(() => getObject('..%2f..%2fetc%2fpasswd'), /Invalid storage key|ENOENT/);
});

test('SECURITY: deleteObject rejects a path-traversal key', async () => {
  await assert.rejects(() => deleteObject('../outside.txt'), /Invalid storage key/);
});

test('deleteObject removes a stored file; subsequent getObject fails', async () => {
  const key = await putObject(Buffer.from('to be deleted'), 'temp.txt');
  await deleteObject(key);
  await assert.rejects(() => getObject(key));
});

test('sanitized filenames strip unsafe characters but keep the key usable', async () => {
  const key = await putObject(Buffer.from('x'), '../../evil name!.txt');
  assert.equal(key.includes('/'), false);
  assert.equal(key.includes('..'), false);
  const content = await getObject(key);
  assert.equal(content.toString(), 'x');
});
