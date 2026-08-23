// Run with: node --test src/middleware/__tests__/rateLimit.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { rateLimit, createMemoryStore, fieldKey } = require('../rateLimit');

// Minimal fake Express req/res so we can unit-test the middleware
// without pulling in supertest/express (not installed in this sandbox).
function fakeReqRes(ip = '1.2.3.4', body = {}) {
  const headers = {};
  const req = { ip, body };
  const res = {
    statusCode: 200,
    body: null,
    setHeader(k, v) { headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    _headers: headers,
  };
  return { req, res };
}

// rateLimit() middleware is async (it awaits store.hit(), which may be
// a Promise for non-memory stores like Redis — see rateLimit.js's
// comment on why). This awaits the middleware's own returned promise
// directly (simpler and more reliable than trying to race it against
// the next() callback) — by the time that promise settles, next() has
// already been called if the request was allowed through.
async function runMiddleware(mw, req, res) {
  let nextCalled = false;
  await mw(req, res, () => { nextCalled = true; });
  return nextCalled ? 'next' : 'handled';
}

test('allows requests under the limit', async () => {
  const store = createMemoryStore();
  const mw = rateLimit({ windowMs: 60_000, max: 3, store });
  let nextCalled = 0;
  for (let i = 0; i < 3; i++) {
    const { req, res } = fakeReqRes('9.9.9.9');
    if ((await runMiddleware(mw, req, res)) === 'next') nextCalled++;
    assert.equal(res.statusCode, 200);
  }
  assert.equal(nextCalled, 3);
});

test('blocks requests once the limit is exceeded, with 429 + Retry-After', async () => {
  const store = createMemoryStore();
  const mw = rateLimit({ windowMs: 60_000, max: 2, store, message: 'slow down' });
  let nextCalled = 0;

  for (let i = 0; i < 2; i++) {
    const { req, res } = fakeReqRes('5.5.5.5');
    if ((await runMiddleware(mw, req, res)) === 'next') nextCalled++;
  }

  const { req, res } = fakeReqRes('5.5.5.5');
  if ((await runMiddleware(mw, req, res)) === 'next') nextCalled++;

  assert.equal(nextCalled, 2, 'next() should not be called on the blocked request');
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error, 'slow down');
  assert.ok(res._headers['Retry-After']);
});

test('tracks separate keys (IPs) independently', async () => {
  const store = createMemoryStore();
  const mw = rateLimit({ windowMs: 60_000, max: 1, store });

  const a1 = fakeReqRes('1.1.1.1');
  await runMiddleware(mw, a1.req, a1.res);
  assert.equal(a1.res.statusCode, 200);

  const a2 = fakeReqRes('1.1.1.1');
  await runMiddleware(mw, a2.req, a2.res);
  assert.equal(a2.res.statusCode, 429, 'second request from same IP should be blocked');

  const b1 = fakeReqRes('2.2.2.2');
  await runMiddleware(mw, b1.req, b1.res);
  assert.equal(b1.res.statusCode, 200, 'a different IP should have its own bucket');
});

test('fieldKey keys purely by a body field (e.g. email) so IP rotation cannot bypass it', async () => {
  const store = createMemoryStore();
  const mw = rateLimit({ windowMs: 60_000, max: 1, store, keyFn: fieldKey('email') });

  const attempt1 = fakeReqRes('3.3.3.3', { email: 'victim@example.com' });
  await runMiddleware(mw, attempt1.req, attempt1.res);
  assert.equal(attempt1.res.statusCode, 200);

  // Same target account, DIFFERENT source IP — should still be blocked,
  // since the key is the email alone (defeats simple IP rotation, the
  // classic credential-stuffing bypass for IP-only rate limits).
  const attempt2 = fakeReqRes('4.4.4.4', { email: 'victim@example.com' });
  await runMiddleware(mw, attempt2.req, attempt2.res);
  assert.equal(attempt2.res.statusCode, 429);

  // Different account (even from the very first IP) — separate bucket,
  // not penalized by someone else's attempts.
  const attempt3 = fakeReqRes('3.3.3.3', { email: 'someone-else@example.com' });
  await runMiddleware(mw, attempt3.req, attempt3.res);
  assert.equal(attempt3.res.statusCode, 200);
});

test('window resets after windowMs elapses', async () => {
  const store = createMemoryStore();
  const mw = rateLimit({ windowMs: 50, max: 1, store });

  const first = fakeReqRes('6.6.6.6');
  await runMiddleware(mw, first.req, first.res);
  assert.equal(first.res.statusCode, 200);

  const second = fakeReqRes('6.6.6.6');
  await runMiddleware(mw, second.req, second.res);
  assert.equal(second.res.statusCode, 429);

  await new Promise((r) => setTimeout(r, 70));

  const third = fakeReqRes('6.6.6.6');
  await runMiddleware(mw, third.req, third.res);
  assert.equal(third.res.statusCode, 200, 'should be allowed again after the window resets');
});

test('a store that throws fails OPEN (request still allowed) rather than blocking all traffic', async () => {
  const brokenStore = {
    hit() { throw new Error('Redis connection refused'); },
  };
  const mw = rateLimit({ windowMs: 60_000, max: 1, store: brokenStore });
  const { req, res } = fakeReqRes('7.7.7.7');
  const result = await runMiddleware(mw, req, res);
  assert.equal(result, 'next', 'next() must still be called when the store itself fails');
  assert.equal(res.statusCode, 200);
});
