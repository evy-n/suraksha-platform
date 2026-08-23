// Run with: node --test src/utils/__tests__/ssrfGuard.test.js
// Uses Node's built-in test runner + assert — no npm install required,
// so this can run even before `npm install` has pulled real deps.
const test = require('node:test');
const assert = require('node:assert/strict');
const { assertPublicTarget, isBlockedIP } = require('../ssrfGuard');

test('isBlockedIP blocks loopback', () => {
  assert.equal(isBlockedIP('127.0.0.1'), true);
  assert.equal(isBlockedIP('127.5.5.5'), true);
});

test('isBlockedIP blocks RFC1918 private ranges', () => {
  assert.equal(isBlockedIP('10.0.0.5'), true);
  assert.equal(isBlockedIP('172.16.5.1'), true);
  assert.equal(isBlockedIP('172.31.255.254'), true);
  assert.equal(isBlockedIP('192.168.1.1'), true);
});

test('isBlockedIP blocks cloud metadata address', () => {
  assert.equal(isBlockedIP('169.254.169.254'), true);
});

test('isBlockedIP blocks IPv6 loopback and unique-local', () => {
  assert.equal(isBlockedIP('::1'), true);
  assert.equal(isBlockedIP('fd00::1'), true);
  assert.equal(isBlockedIP('fe80::1'), true);
});

test('isBlockedIP allows public IPv4 addresses', () => {
  assert.equal(isBlockedIP('8.8.8.8'), false);
  assert.equal(isBlockedIP('1.1.1.1'), false);
  assert.equal(isBlockedIP('93.184.216.34'), false);
});

test('assertPublicTarget rejects literal loopback IP without any DNS lookup', async () => {
  await assert.rejects(() => assertPublicTarget('127.0.0.1'), /not allowed/);
});

test('assertPublicTarget rejects literal private IP', async () => {
  await assert.rejects(() => assertPublicTarget('10.10.10.10'), /not allowed/);
});

test('assertPublicTarget rejects cloud metadata IP literal', async () => {
  await assert.rejects(() => assertPublicTarget('169.254.169.254'), /not allowed/);
});

test('assertPublicTarget rejects "localhost" and internal-style hostnames', async () => {
  await assert.rejects(() => assertPublicTarget('localhost'), /not allowed/);
  await assert.rejects(() => assertPublicTarget('printer.local'), /not allowed/);
  await assert.rejects(() => assertPublicTarget('db.internal'), /not allowed/);
});

test('assertPublicTarget rejects invalid ports', async () => {
  await assert.rejects(() => assertPublicTarget('8.8.8.8', 0), /Invalid target port/);
  await assert.rejects(() => assertPublicTarget('8.8.8.8', 70000), /Invalid target port/);
});

test('assertPublicTarget resolves a public IPv4 literal and returns it unchanged', async () => {
  const result = await assertPublicTarget('8.8.8.8');
  assert.equal(result.ip, '8.8.8.8');
  assert.equal(result.family, 4);
});

// ---- Phase 17 re-audit (see FINAL_AUDIT.md): specifically re-tested
// after the fact against decimal/octal/hex IP encodings, IPv6 bracket
// notation, and userinfo tricks — historically common SSRF-filter
// bypasses. The decimal/octal/hex cases turn out to already be safe
// because securityScanner.js's normalizeUrl() uses the WHATWG `new
// URL()` parser, which normalizes all of these to standard
// dotted-decimal notation before this guard ever sees the hostname
// (verified directly below). The bracketed-IPv6 case was a REAL gap —
// fixed by stripping brackets before the isIP() check; see the fix
// and its comment in ssrfGuard.js.
test('assertPublicTarget blocks bracketed IPv6 loopback literal (regression test for the bracket-stripping fix)', async () => {
  await assert.rejects(() => assertPublicTarget('[::1]'), /not allowed/);
});

test('assertPublicTarget blocks bracketed IPv6 unique-local/link-local literals', async () => {
  await assert.rejects(() => assertPublicTarget('[fd00::1]'), /not allowed/);
  await assert.rejects(() => assertPublicTarget('[fe80::1]'), /not allowed/);
});

test('assertPublicTarget allows a bracketed PUBLIC IPv6 literal (bracket-stripping must not over-block)', async () => {
  // 2001:4860:4860::8888 = Google public DNS, a real public IPv6 address
  const result = await assertPublicTarget('[2001:4860:4860::8888]');
  assert.equal(result.ip, '2001:4860:4860::8888');
  assert.equal(result.family, 6);
});

test("WHATWG URL parser (what securityScanner.js's normalizeUrl uses) already normalizes decimal/octal/hex IP forms to dotted-decimal before this guard ever runs", () => {
  // This documents WHY decimal/octal/hex SSRF bypasses don't need a
  // fix in ssrfGuard.js itself — the normalization happens one layer
  // up, in the URL parser. Asserting the actual platform behavior here
  // (not just describing it in a comment) means this test would FAIL
  // loudly if a future Node version ever changed that behavior.
  assert.equal(new URL('http://2130706433/').hostname, '127.0.0.1'); // decimal
  assert.equal(new URL('http://0177.0.0.1/').hostname, '127.0.0.1'); // octal
  assert.equal(new URL('http://0x7f000001/').hostname, '127.0.0.1'); // hex
});

test('assertPublicTarget blocks the userinfo-prefixed form of a private IP (e.g. http://user@127.0.0.1/)', async () => {
  // new URL('http://evil.com@127.0.0.1/').hostname correctly extracts
  // just "127.0.0.1", ignoring the userinfo before the @ — verifying
  // that holds through the full assertPublicTarget path, not just the
  // URL parser in isolation.
  const hostname = new URL('http://evil.com@127.0.0.1/').hostname;
  await assert.rejects(() => assertPublicTarget(hostname), /not allowed/);
});
