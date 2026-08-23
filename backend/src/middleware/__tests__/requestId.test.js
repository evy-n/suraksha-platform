// Run with: node --test src/middleware/__tests__/requestId.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const requestId = require('../requestId');

function fakeReqRes(headers = {}) {
  const responseHeaders = {};
  return {
    req: { headers },
    res: { setHeader(k, v) { responseHeaders[k] = v; }, _headers: responseHeaders },
  };
}

test('generates a fresh UUID when no X-Request-Id header is present', () => {
  const { req, res } = fakeReqRes();
  let called = false;
  requestId(req, res, () => { called = true; });
  assert.equal(called, true);
  assert.match(req.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(res._headers['X-Request-Id'], req.requestId);
});

test('reuses an incoming X-Request-Id header (e.g. from a reverse proxy) for end-to-end tracing', () => {
  const { req, res } = fakeReqRes({ 'x-request-id': 'proxy-assigned-id-123' });
  requestId(req, res, () => {});
  assert.equal(req.requestId, 'proxy-assigned-id-123');
});

test('ignores a suspiciously long incoming header (basic sanity limit, not a trusted client value)', () => {
  const { req, res } = fakeReqRes({ 'x-request-id': 'x'.repeat(500) });
  requestId(req, res, () => {});
  assert.notEqual(req.requestId, 'x'.repeat(500));
  assert.match(req.requestId, /^[0-9a-f-]{36}$/); // falls back to a generated UUID
});

test('two requests without an incoming header get different IDs', () => {
  const a = fakeReqRes();
  const b = fakeReqRes();
  requestId(a.req, a.res, () => {});
  requestId(b.req, b.res, () => {});
  assert.notEqual(a.req.requestId, b.req.requestId);
});
