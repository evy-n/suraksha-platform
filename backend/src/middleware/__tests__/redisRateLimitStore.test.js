// Run with: node --test src/middleware/__tests__/redisRateLimitStore.test.js
//
// No live Redis server is available in this sandbox, so this tests the
// store's counting/windowing LOGIC against a fake client that
// implements the same incr/pexpire/pttl contract a real ioredis
// instance would — it verifies createRedisStore()'s own code is
// correct, not actual Redis network behavior. See this file's header
// comment in redisRateLimitStore.js for what still needs verifying
// against real Redis before production use.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRedisStore } = require('../redisRateLimitStore');
const { rateLimit } = require('../rateLimit');

function createFakeRedisClient() {
  const store = new Map(); // key -> { count, expiresAt }
  return {
    async incr(key) {
      const now = Date.now();
      const entry = store.get(key);
      if (!entry || entry.expiresAt <= now) {
        store.set(key, { count: 1, expiresAt: null });
        return 1;
      }
      entry.count += 1;
      return entry.count;
    },
    async pexpire(key, ms) {
      const entry = store.get(key);
      if (entry) entry.expiresAt = Date.now() + ms;
      return 1;
    },
    async pttl(key) {
      const entry = store.get(key);
      if (!entry || !entry.expiresAt) return -1;
      return Math.max(0, entry.expiresAt - Date.now());
    },
    async del(key) {
      store.delete(key);
    },
    _store: store,
  };
}

test('createRedisStore requires a client with the expected methods', () => {
  assert.throws(() => createRedisStore({}), /requires a client/);
  assert.throws(() => createRedisStore(null), /requires a client/);
});

test('hit() increments count and returns it, setting expiry on first hit', async () => {
  const client = createFakeRedisClient();
  const store = createRedisStore(client);

  const first = await store.hit('user-a', 60000);
  assert.equal(first.count, 1);

  const second = await store.hit('user-a', 60000);
  assert.equal(second.count, 2);

  const third = await store.hit('user-a', 60000);
  assert.equal(third.count, 3);
});

test('different keys are tracked independently', async () => {
  const client = createFakeRedisClient();
  const store = createRedisStore(client);

  await store.hit('user-a', 60000);
  await store.hit('user-a', 60000);
  const b = await store.hit('user-b', 60000);

  assert.equal(b.count, 1, 'a different key must not share count with user-a');
});

test('reset() clears a key so the next hit starts a fresh window', async () => {
  const client = createFakeRedisClient();
  const store = createRedisStore(client);

  await store.hit('user-a', 60000);
  await store.hit('user-a', 60000);
  await store.reset('user-a');

  const afterReset = await store.hit('user-a', 60000);
  assert.equal(afterReset.count, 1);
});

test('full integration: rateLimit() middleware works correctly with the Redis-shaped store (same interface as the in-memory default)', () => {
  const client = createFakeRedisClient();
  const store = createRedisStore(client);
  const mw = rateLimit({ windowMs: 60000, max: 2, store });

  function fakeReqRes(ip) {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    return { req: { ip }, res };
  }

  return (async () => {
    let nextCalls = 0;
    for (let i = 0; i < 2; i++) {
      const { req, res } = fakeReqRes('1.2.3.4');
      await mw(req, res, () => { nextCalls++; });
      assert.equal(res.statusCode, 200);
    }
    const blocked = fakeReqRes('1.2.3.4');
    await mw(blocked.req, blocked.res, () => { nextCalls++; });
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(nextCalls, 2);
  })();
});
