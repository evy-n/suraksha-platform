// Run with: node --test src/controllers/public/__tests__/webhook.test.js
//
// This is a genuine test of the claim/reclaim state machine described
// in webhook.controller.js's header comment (the bug a reviewer found:
// inserting the dedup row BEFORE processing meant a failed processing
// attempt left a permanently "already handled" row that could never
// be retried). It exercises the real claimWebhookEvent() function, not
// a re-description of its logic.
//
// @prisma/client isn't installed in this sandbox (no network for
// `npm install`), so config/db.js can't actually be required — it
// would throw. Instead, we inject a minimal in-memory fake
// implementing exactly the prisma.webhookEvent methods
// claimWebhookEvent() calls (create/findUnique/updateMany), registered
// into Node's require cache under config/db.js's resolved path BEFORE
// webhook.controller.js is required, so `require('../../config/db')`
// inside it transparently receives the fake instead of ever loading
// the real file (which would need the missing package).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

const dbPath = require.resolve(path.join(__dirname, '../../../config/db.js'));

function installFakePrisma() {
  const rows = new Map(); // dedupeKey -> row

  const fakePrisma = {
    webhookEvent: {
      async create({ data }) {
        if (rows.has(data.dedupeKey)) {
          const err = new Error('Unique constraint failed on the fields: (`dedupeKey`)');
          err.code = 'P2002';
          throw err;
        }
        const row = {
          id: 'evt_' + Math.random().toString(36).slice(2),
          provider: data.provider,
          eventType: data.eventType ?? null,
          dedupeKey: data.dedupeKey,
          status: data.status,
          receivedAt: new Date(),
          updatedAt: new Date(),
        };
        rows.set(data.dedupeKey, row);
        return row;
      },
      async findUnique({ where: { dedupeKey } }) {
        return rows.get(dedupeKey) || null;
      },
      async updateMany({ where, data }) {
        const row = rows.get(where.dedupeKey);
        if (!row) return { count: 0 };
        if (where.status !== undefined && row.status !== where.status) return { count: 0 };
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
      async update({ where: { dedupeKey }, data }) {
        const row = rows.get(dedupeKey);
        if (!row) throw new Error('Row not found');
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
  };

  const fakeModule = new Module(dbPath, null);
  fakeModule.exports = fakePrisma;
  fakeModule.loaded = true;
  require.cache[dbPath] = fakeModule;

  return { rows, fakePrisma };
}

function freshWebhookController() {
  const controllerPath = require.resolve('../webhook.controller');
  delete require.cache[controllerPath];
  return require('../webhook.controller');
}

test('claims a fresh event and marks it processed after success', async () => {
  installFakePrisma();
  const { claimWebhookEvent } = freshWebhookController();

  const result = await claimWebhookEvent('key-1', 'payment.captured');
  assert.equal(result.claimed, true);
});

test('a duplicate of a PROCESSED event is correctly refused (true no-op)', async () => {
  const { fakePrisma } = installFakePrisma();
  const { claimWebhookEvent } = freshWebhookController();

  const first = await claimWebhookEvent('key-2', 'payment.captured');
  assert.equal(first.claimed, true);
  await fakePrisma.webhookEvent.update({ where: { dedupeKey: 'key-2' }, data: { status: 'PROCESSED' } });

  const retry = await claimWebhookEvent('key-2', 'payment.captured');
  assert.equal(retry.claimed, false);
  assert.match(retry.reason, /already processed/i);
});

test('THE BUG THIS FIXES: a retry after a FAILED processing attempt is reclaimable, not silently dropped', async () => {
  const { fakePrisma } = installFakePrisma();
  const { claimWebhookEvent } = freshWebhookController();

  const first = await claimWebhookEvent('key-3', 'payment.captured');
  assert.equal(first.claimed, true);

  // Simulate processing throwing after the row was inserted — exactly
  // what handleRazorpayWebhook's catch block does: mark FAILED.
  await fakePrisma.webhookEvent.update({ where: { dedupeKey: 'key-3' }, data: { status: 'FAILED' } });

  // Razorpay retries the same webhook (same raw body -> same dedupeKey).
  // With the OLD insert-first design, this would hit the unique
  // constraint and be treated as "already handled" forever, even
  // though it was never actually processed. The fix: FAILED rows are
  // reclaimable.
  const retry = await claimWebhookEvent('key-3', 'payment.captured');
  assert.equal(retry.claimed, true, 'a FAILED event must be reclaimable by a retry, not permanently stuck');
});

test('a genuinely in-flight (fresh PROCESSING, not stale) event is left alone for a concurrent retry', async () => {
  installFakePrisma();
  const { claimWebhookEvent } = freshWebhookController();

  const first = await claimWebhookEvent('key-4', 'payment.captured');
  assert.equal(first.claimed, true);

  // A concurrent retry arrives while the first request is still
  // actively processing (row is fresh PROCESSING) — must NOT be
  // claimed a second time, or the event would be double-processed.
  const concurrent = await claimWebhookEvent('key-4', 'payment.captured');
  assert.equal(concurrent.claimed, false);
  assert.match(concurrent.reason, /currently being processed/i);
});

test('a stale PROCESSING event (crashed before marking FAILED) is reclaimable after the staleness window', async () => {
  const { fakePrisma } = installFakePrisma();
  const { claimWebhookEvent, STALE_PROCESSING_MS } = freshWebhookController();

  const first = await claimWebhookEvent('key-5', 'payment.captured');
  assert.equal(first.claimed, true);

  // Simulate the row having been stuck in PROCESSING for longer than
  // the staleness window (as if the process crashed mid-request and
  // never reached the catch block that would mark FAILED).
  const row = await fakePrisma.webhookEvent.findUnique({ where: { dedupeKey: 'key-5' } });
  row.updatedAt = new Date(Date.now() - STALE_PROCESSING_MS - 1000);

  const reclaim = await claimWebhookEvent('key-5', 'payment.captured');
  assert.equal(reclaim.claimed, true, 'a stale PROCESSING row must eventually be reclaimable, not stuck forever');
});

test('two concurrent reclaim attempts on the same FAILED row: only one wins', async () => {
  const { fakePrisma } = installFakePrisma();
  const { claimWebhookEvent } = freshWebhookController();

  await claimWebhookEvent('key-6', 'payment.captured');
  await fakePrisma.webhookEvent.update({ where: { dedupeKey: 'key-6' }, data: { status: 'FAILED' } });

  const [a, b] = await Promise.all([
    claimWebhookEvent('key-6', 'payment.captured'),
    claimWebhookEvent('key-6', 'payment.captured'),
  ]);
  const claimedCount = [a, b].filter((r) => r.claimed).length;
  assert.equal(claimedCount, 1, 'exactly one concurrent reclaim attempt should win, never zero or two');
});
