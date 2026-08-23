// Run with: node --test src/middleware/__tests__/roleGuard.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { requireSuperAdmin, requireAdminRole } = require('../roleGuard');

function fakeReqRes(adminRole) {
  const res = {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  const req = { admin: adminRole ? { adminId: 'a1', role: adminRole } : null };
  return { req, res };
}

test('requireSuperAdmin allows SUPER_ADMIN and blocks everyone else', () => {
  let calledNext = false;
  const allowed = fakeReqRes('SUPER_ADMIN');
  requireSuperAdmin(allowed.req, allowed.res, () => { calledNext = true; });
  assert.equal(calledNext, true);

  for (const role of ['SUPPORT', 'SALES', 'DPO', null]) {
    calledNext = false;
    const { req, res } = fakeReqRes(role);
    requireSuperAdmin(req, res, () => { calledNext = true; });
    assert.equal(calledNext, false, `role ${role} must be blocked`);
    assert.equal(res.statusCode, 403);
  }
});

test('requireAdminRole allows exactly the listed roles and blocks everything else', () => {
  const guard = requireAdminRole('DPO', 'SUPER_ADMIN');

  for (const role of ['DPO', 'SUPER_ADMIN']) {
    let calledNext = false;
    const { req, res } = fakeReqRes(role);
    guard(req, res, () => { calledNext = true; });
    assert.equal(calledNext, true, `role ${role} should be allowed`);
  }

  for (const role of ['SUPPORT', 'SALES', null]) {
    let calledNext = false;
    const { req, res } = fakeReqRes(role);
    guard(req, res, () => { calledNext = true; });
    assert.equal(calledNext, false, `role ${role} should be blocked`);
    assert.equal(res.statusCode, 403);
  }
});

test('requireAdminRole with no req.admin at all (adminAuth somehow skipped) is blocked, not treated as a wildcard', () => {
  const guard = requireAdminRole('SUPER_ADMIN');
  let calledNext = false;
  const { req, res } = fakeReqRes(null);
  guard(req, res, () => { calledNext = true; });
  assert.equal(calledNext, false);
  assert.equal(res.statusCode, 403);
});

// ---------------------------------------------------------------------
// RBAC MATRIX — data-driven check against the ACTUAL route source files
// (not a hand-maintained description that can silently drift from the
// real code). Reads each routes/admin/*.routes.js file's source text
// and asserts the specific sensitive endpoints this project decided
// should be role-gated actually mention requireAdminRole/
// requireSuperAdmin on the expected line. This is intentionally a
// blunt regex-based check, not a full route-execution test (that would
// need a running Express app + Prisma) — but it DOES mean a future
// edit that accidentally removes a role guard from one of these
// specific routes fails this test, rather than silently regressing
// until a human notices.
// ---------------------------------------------------------------------
const fs = require('node:fs');
const path = require('node:path');

function readRouteFile(name) {
  return fs.readFileSync(path.join(__dirname, '../../routes/admin', name), 'utf8');
}

test('RBAC MATRIX: admin billing routes require SUPER_ADMIN', () => {
  const src = readRouteFile('billing.routes.js');
  assert.match(src, /billingAdminOnly.*=.*requireAdminRole\('SUPER_ADMIN'\)/s);
  assert.match(src, /router\.get\('\/payments',\s*billingAdminOnly/);
  assert.match(src, /router\.post\('\/:paymentId\/refund',\s*billingAdminOnly/);
  assert.match(src, /router\.post\('\/:companyId\/change-plan',\s*billingAdminOnly/);
});

test('RBAC MATRIX: admin audit-log route requires SUPER_ADMIN', () => {
  const src = readRouteFile('auditLog.routes.js');
  assert.match(src, /requireAdminRole\('SUPER_ADMIN'\)/);
});

test('RBAC MATRIX: admin company detail route excludes SALES (SUPER_ADMIN/DPO/SUPPORT only)', () => {
  const src = readRouteFile('companies.routes.js');
  assert.match(src, /requireAdminRole\('SUPER_ADMIN',\s*'DPO',\s*'SUPPORT'\)/);
  assert.doesNotMatch(src, /'SALES'/);
});

test('RBAC MATRIX: DPO chat routes are DPO/SUPER_ADMIN only, excluding SUPPORT/SALES', () => {
  const src = readRouteFile('dpoChat.routes.js');
  assert.match(src, /requireAdminRole\('DPO',\s*'SUPER_ADMIN'\)/);
});

test('RBAC MATRIX: evidence review routes exclude SALES', () => {
  const src = readRouteFile('evidence.routes.js');
  assert.match(src, /requireAdminRole\('SUPER_ADMIN',\s*'DPO',\s*'SUPPORT'\)/);
  assert.doesNotMatch(src, /'SALES'/);
});
