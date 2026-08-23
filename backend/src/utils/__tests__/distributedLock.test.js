// Run with: node --test src/utils/__tests__/distributedLock.test.js
// Same fake-Prisma-via-require.cache approach as
// controllers/public/__tests__/webhook.test.js, for the same reason:
// @prisma/client isn't installed in this sandbox.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');

const dbPath = require.resolve(path.join(__dirname, '../../config/db.js'));

function installFakePrisma() {
  const rows = new Map(); // jobName -> row

  const fakePrisma = {
    schedulerLock: {
      async create({ data }) {
        if (rows.has(data.jobName)) {
          const err = new Error('Unique constraint failed on the fields: (`jobName`)');
          err.code = 'P2002';
          throw err;
        }
        const row = { id: 'lock_' + Math.random().toString(36).slice(2), ...data };
        rows.set(data.jobName, row);
        return row;
      },
      async updateMany({ where, data }) {
        const row = rows.get(where.jobName);
        if (!row) return { count: 0 };
        if (where.expiresAt && where.expiresAt.lt) {
          if (!(row.expiresAt < where.expiresAt.lt)) return { count: 0 }; // not actually expired — refuse to steal
        }
        Object.assign(row, data);
        return { count: 1 };
      },
      async deleteMany({ where }) {
        const row = rows.get(where.jobName);
        if (!row) return { count: 0 };
        if (where.lockedBy && row.lockedBy !== where.lockedBy) return { count: 0 }; // not ours — refuse to delete
        rows.delete(where.jobName);
        return { count: 1 };
      },
    },
  };

  const fakeModule = new Module(dbPath, null);
  fakeModule.exports = fakePrisma;
  fakeModule.loaded = true;
  require.cache[dbPath] = fakeModule;

  return { rows, fakePrisma };
}

function freshDistributedLock() {
  const modPath = require.resolve('../distributedLock');
  delete require.cache[modPath];
  return require('../distributedLock');
}

test('a single instance successfully claims and runs the job', async () => {
  installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  let ran = false;
  const result = await withDistributedLock('daily-scan', 60000, async () => { ran = true; });
  assert.equal(result.ran, true);
  assert.equal(ran, true);
});

test('the lock is released after the job completes, so a later run can claim it again', async () => {
  installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  await withDistributedLock('daily-scan', 60000, async () => {});
  const second = await withDistributedLock('daily-scan', 60000, async () => {});
  assert.equal(second.ran, true, 'lock must be released after a successful run so the next tick can claim it');
});

test('THE CORE GUARANTEE: a second "instance" cannot run the same job while the first is still active', async () => {
  installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  let firstRunning = false;
  let secondRan = false;

  // Simulate instance A's job still in progress (holding the lock) —
  // instance B (a concurrent call for the SAME jobName) must be
  // refused, not run in parallel.
  const firstPromise = withDistributedLock('daily-scan', 60000, async () => {
    firstRunning = true;
    await new Promise((r) => setTimeout(r, 30));
    firstRunning = false;
  });

  // Give the first call a moment to actually claim the lock before B tries.
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(firstRunning, true, 'sanity check: first job should be mid-run right now');

  const secondResult = await withDistributedLock('daily-scan', 60000, async () => { secondRan = true; });
  assert.equal(secondResult.ran, false, 'a concurrent instance must NOT be able to claim an active lock');
  assert.equal(secondRan, false);

  await firstPromise;
});

test('the lock releases even if the job throws, so a failed run does not permanently block future runs', async () => {
  installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  await assert.rejects(() => withDistributedLock('daily-scan', 60000, async () => { throw new Error('scan failed'); }));

  const retry = await withDistributedLock('daily-scan', 60000, async () => {});
  assert.equal(retry.ran, true, 'lock must be released in a finally block, not only on success');
});

test('an expired lease is reclaimable by another instance (crash-recovery)', async () => {
  const { rows } = installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  // Simulate instance A claiming the lock and then crashing (never
  // reaching the release step) with a lease that has since expired.
  rows.set('daily-scan', {
    id: 'preexisting',
    jobName: 'daily-scan',
    lockedBy: 'crashed-instance',
    lockedAt: new Date(Date.now() - 120000),
    expiresAt: new Date(Date.now() - 60000), // already expired
  });

  let ran = false;
  const result = await withDistributedLock('daily-scan', 60000, async () => { ran = true; });
  assert.equal(result.ran, true, 'an expired lease must be reclaimable, not stuck forever');
  assert.equal(ran, true);
});

test('a NOT-YET-expired lease cannot be stolen (guards against a live instance being pre-empted)', async () => {
  const { rows } = installFakePrisma();
  const { withDistributedLock } = freshDistributedLock();

  rows.set('daily-scan', {
    id: 'preexisting',
    jobName: 'daily-scan',
    lockedBy: 'still-alive-instance',
    lockedAt: new Date(),
    expiresAt: new Date(Date.now() + 60000), // still valid for another minute
  });

  const result = await withDistributedLock('daily-scan', 60000, async () => {});
  assert.equal(result.ran, false, 'a lease that has not expired must not be stealable');
});
