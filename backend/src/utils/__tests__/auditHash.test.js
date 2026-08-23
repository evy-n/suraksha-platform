// Run with: node --test src/utils/__tests__/auditHash.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeAuditHash, verifyChain } = require('../auditHash');

function makeRow(overrides) {
  return {
    previousHash: null,
    actorType: 'ADMIN',
    actorId: 'admin-1',
    action: 'ADMIN_LOGIN',
    targetType: null,
    targetId: null,
    metadata: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('computeAuditHash is deterministic for identical input', () => {
  const row = makeRow({});
  assert.equal(computeAuditHash(row), computeAuditHash(row));
});

test('computeAuditHash changes if any field changes (tamper-evidence)', () => {
  const original = computeAuditHash(makeRow({}));
  const tamperedAction = computeAuditHash(makeRow({ action: 'REFUND_ISSUED' }));
  const tamperedActor = computeAuditHash(makeRow({ actorId: 'admin-2' }));
  assert.notEqual(original, tamperedAction);
  assert.notEqual(original, tamperedActor);
});

test('verifyChain accepts a genuinely valid chain of 3 linked entries', () => {
  const row1 = makeRow({ previousHash: null });
  row1.hash = computeAuditHash(row1);

  const row2 = makeRow({ previousHash: row1.hash, action: 'REFUND_ISSUED' });
  row2.hash = computeAuditHash(row2);

  const row3 = makeRow({ previousHash: row2.hash, action: 'PLAN_CHANGED' });
  row3.hash = computeAuditHash(row3);

  assert.deepEqual(verifyChain([row1, row2, row3]), { valid: true });
});

test('verifyChain detects a row whose content was altered after being written', () => {
  const row1 = makeRow({ previousHash: null });
  row1.hash = computeAuditHash(row1);
  const row2 = makeRow({ previousHash: row1.hash, action: 'REFUND_ISSUED' });
  row2.hash = computeAuditHash(row2);

  // Simulate someone editing row1's action directly in the DB after
  // the fact, without recomputing its hash (which a determined insider
  // WOULD do — see the honest limitation noted in auditHash.js — but
  // this confirms accidental/partial tampering is caught).
  row1.action = 'TAMPERED_ACTION';

  const result = verifyChain([row1, row2]);
  assert.equal(result.valid, false);
  assert.equal(result.brokenAtIndex, 0);
});

test('verifyChain detects a broken link (previousHash mismatch, e.g. a deleted middle row)', () => {
  const row1 = makeRow({ previousHash: null });
  row1.hash = computeAuditHash(row1);
  const row2 = makeRow({ previousHash: row1.hash, action: 'REFUND_ISSUED' });
  row2.hash = computeAuditHash(row2);
  const row3 = makeRow({ previousHash: row2.hash, action: 'PLAN_CHANGED' });
  row3.hash = computeAuditHash(row3);

  // Simulate row2 being deleted — row3 now directly follows row1 in
  // the queried list, but row3.previousHash still points to the
  // (now-missing) row2's hash.
  const result = verifyChain([row1, row3]);
  assert.equal(result.valid, false);
  assert.equal(result.brokenAtIndex, 1);
});
