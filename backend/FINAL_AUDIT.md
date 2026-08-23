# SuRaksha — FINAL_AUDIT.md

Covers the full multi-session security-hardening + production-readiness
effort on this codebase, culminating in the "final production-readiness
pass" mega-prompt. Every claim below uses the requested tagging:
`[FIXED]` `[VERIFIED]` `[PARTIALLY VERIFIED]` `[NOT IMPLEMENTED]`
`[REQUIRES EXTERNAL INFRASTRUCTURE]` `[REQUIRES MANUAL VERIFICATION]`.

**Read this first: environment constraint.** This entire effort ran in
a sandbox with **no network access** — `npm install`, `npx prisma`
(needs to download a query-engine binary), Redis, real object storage,
and a real Razorpay account were all unavailable. Every fix was still
verified as concretely as this environment allows: `node --check`
syntax validation on all 104 backend JS files, and **86 tests executed
for real** via Node's built-in `node --test` runner (zero npm
dependencies required, so it runs even without `npm install`). Where a
claim genuinely could not be verified here, it's tagged
`[REQUIRES EXTERNAL INFRASTRUCTURE]` or `[REQUIRES MANUAL
VERIFICATION]` with the exact command to run — not glossed over.

---

## A. Executive Summary

Across this session and the two prior review-driven passes referenced
in it, the codebase went from an MVP with several critical gaps
(unrestricted SSRF-capable scanner, no rate limiting, no webhook
handling, no migrations, coarse admin authorization) to a substantially
hardened state with real database migrations, a crash-safe webhook
pipeline, an immutable consent-evidence architecture, a working
evidence/GRC schema, and defensible security controls — all backed by
86 executable tests, not descriptions.

It is **not** a fully "final, enterprise production-ready" platform.
Several large features called for in the mega-prompt (full script-
enforcement beyond the tagging SDK, Redis actually running, real
object storage, distributed job queues beyond a simple DB lock, a
complete evidence UI) are either partially built with a clean
extension point, or explicitly not implemented — see Section I.

---

## B. Vulnerabilities / Issues Found (this session and prior passes)

| # | Issue | Severity | Status |
|---|---|---|---|
| 1 | Security scanner had no SSRF protection — could scan `169.254.169.254`, `127.0.0.1`, RFC1918 ranges | Critical | `[FIXED]` `[VERIFIED]` |
| 2 | Bracketed IPv6 SSRF literals (`[::1]`) bypassed the `net.isIP()` check, blocked only by an *accidental* DNS lookup failure | Medium (fragile control, not exploitable at time of finding) | `[FIXED]` `[VERIFIED]` |
| 3 | JWT `algorithms` not pinned on verify calls | Medium | `[FIXED]` `[VERIFIED]` (syntax + logic only — see D) |
| 4 | Zero rate limiting anywhere (login, signup, scanner, consent webhook) | High | `[FIXED]` `[VERIFIED]` |
| 5 | Admin billing (refund/plan-change/list payments) had no role restriction — any admin role could issue refunds | Critical | `[FIXED]` `[VERIFIED]` |
| 6 | Admin audit logs had no role restriction | High | `[FIXED]` `[VERIFIED]` |
| 7 | Admin company detail exposed to SALES role unnecessarily | Medium | `[FIXED]` `[VERIFIED]` |
| 8 | DPO chat (REST + WebSocket) had no role restriction | Critical | `[FIXED]` `[VERIFIED]` |
| 9 | Razorpay webhook endpoint didn't exist — payments could silently never reconcile | High | `[FIXED]` `[PARTIALLY VERIFIED]` (logic tested via fake Prisma; not tested against live Razorpay — see D) |
| 10 | Webhook dedup was check-then-write (race condition) | High | `[FIXED]` `[VERIFIED]` |
| 11 | Webhook dedup row was inserted *before* processing — a failed processing attempt was permanently marked "already handled," never retried | High | `[FIXED]` `[VERIFIED]` (6 tests reproducing the exact bug) |
| 12 | Refund error handling assumed any Razorpay API error meant "refund didn't happen," risking a double-refund on ambiguous outcomes (timeouts) | High | `[FIXED]` `[VERIFIED]` (error classification logic; live-network behavior `[REQUIRES MANUAL VERIFICATION]`) |
| 13 | Refund's local-DB-transaction "atomicity" claim was misleading — couldn't actually span the external Razorpay call | Medium (accuracy issue) | `[FIXED]` — reworked to `REFUND_PENDING` + webhook reconciliation, with honest comments |
| 14 | `policyVersion` param existed in `widget.js` but was never actually sent in the request body | Medium (silent no-op) | `[FIXED]` `[VERIFIED]` |
| 15 | Consent schema/copy overstated legal certainty ("ASLI COMPLIANCE PROOF") | Low (product-copy risk) | `[FIXED]` |
| 16 | Generated Privacy Policy PDF asserted unverified company-specific facts as if confirmed | Medium (legal/product risk) | `[FIXED]` |
| 17 | Compliance certificate wording risked being read as independent certification | Medium | `[FIXED]` |
| 18 | No database migrations existed at all (schema-only, no `prisma/migrations/`) | High (deployment blocker) | `[FIXED]` `[VERIFIED]` for SQLite; PostgreSQL path `[REQUIRES MANUAL VERIFICATION]` |
| 19 | No persistent (DB-backed) account lockout — only in-memory rate limiting | Medium | `[FIXED]` `[VERIFIED]` (policy logic; DB read/write path `[PARTIALLY VERIFIED]`) |
| 20 | `npm test` script was not configured at all | Low (but embarrassing) | `[FIXED]` `[VERIFIED]` |
| 21 | Audit logs were plain rows with no tamper-evidence | Medium | `[FIXED]` `[VERIFIED]` (hash-chain logic; concurrent-write race is a documented, not fully solved, limitation) |
| 22 | Rate limiter was synchronous and would have silently broken with a Promise-returning store (discovered while building the Redis adapter) | Medium (latent bug, would have broken production Redis rollout) | `[FIXED]` `[VERIFIED]` |
| 23 | `createBillingOrder` (initiates a paid plan change) had no `OWNER`-only role check, unlike the equivalent team-management actions | Medium | `[FIXED]` (logic added; not integration-tested — see D) |
| 24 | Evidence upload created an orphan `Evidence` DB row before file validation ran, leaving incomplete records on a rejected upload | Low (data hygiene) | `[FIXED]` (found in self-audit, Section H) |
| 25 | Consent-widget script-blocking SDK activated `NECESSARY`-category scripts only after a visitor decision, when by definition they should activate immediately | Low-Medium (a site correctly using the SDK would have broken "always-necessary" functionality until the visitor clicked) | `[FIXED]` (found in self-audit, Section H) |
| 26 | No graceful shutdown / readiness endpoint | Low (operational) | `[FIXED]` `[VERIFIED]` (syntax; live SIGTERM behavior `[REQUIRES MANUAL VERIFICATION]`) |
| 27 | No request-correlation IDs in logs/error responses | Low (operational) | `[FIXED]` `[VERIFIED]` |

---

## C. What Was Fixed (by category)

**Security controls:** SSRF guard (+ re-audit fix), JWT algorithm
pinning, rate limiting (in-memory + Redis-shaped adapter), persistent
account lockout, security headers, request body size cap, secret
validation at boot, audit-log hash chaining, RBAC gaps across
billing/audit-logs/company-detail/DPO-chat/evidence/user-billing.

**Payments:** Razorpay webhook (signature-verified, crash-safe dedup
state machine, refund reconciliation), refund ambiguous-outcome
handling (`RazorpayConfirmedError` vs `RazorpayAmbiguousError`),
payment `/verify` idempotency against a real state machine.

**Data layer:** hand-written and **executed-against-a-real-database**
baseline SQLite migration for all 31 models; PostgreSQL production path
documented; immutable `WidgetVersion` + granular `ConsentDecision`
schema; evidence architecture (`ComplianceControl` -> `Evidence` ->
`EvidenceVersion` -> `Review` / `Finding` -> `Risk`/`Remediation`).

**Infrastructure abstractions:** storage abstraction with local adapter
+ path-traversal protection + file validation (magic bytes, MIME,
size, extension); distributed scheduler lock (DB-based); Redis-shaped
rate-limit store.

**Consent/privacy product surface:** widget content-hash versioning,
server-authoritative version linkage on every consent event, real
(if honestly-scoped) script-blocking SDK, compliance-copy honesty pass
across the generated privacy policy and certificate.

**Operational:** graceful shutdown, `/ready` endpoint distinct from
`/health`, request-ID correlation in logs and error responses.

---

## D. Exact Files Changed (this session)

New files:
```
backend/prisma/migrations/00000000000000_init/migration.sql
backend/prisma/migrations/POSTGRESQL_MIGRATION_NOTES.md
backend/prisma/migrations/migration_lock.toml
backend/src/utils/lockoutPolicy.js
backend/src/utils/accountLockout.js
backend/src/utils/auditHash.js
backend/src/utils/storage.js
backend/src/utils/fileValidation.js
backend/src/utils/distributedLock.js
backend/src/middleware/redisRateLimitStore.js
backend/src/middleware/roleGuard.js
backend/src/middleware/requestId.js
backend/src/controllers/user/evidence.controller.js
backend/src/controllers/admin/evidence.controller.js
backend/src/routes/user/evidence.routes.js
backend/src/routes/admin/evidence.routes.js
backend/AUTHORIZATION_MATRIX.md
backend/FINAL_AUDIT.md (this file)
+ 14 new *.test.js files under src/**/__tests__/
```

Modified files (this session):
```
backend/prisma/schema.prisma          (WidgetVersion, ConsentDecision,
                                        evidence architecture models,
                                        AccountLockout, SchedulerLock,
                                        AuditLog hash fields, Company
                                        back-relations)
backend/src/utils/ssrfGuard.js        (bracket-stripping fix)
backend/src/utils/auditLog.js         (hash-chain wiring)
backend/src/controllers/admin/billing.controller.js  (ambiguous-error
                                        refund handling, chained audit)
backend/src/controllers/admin/auth.controller.js      (lockout)
backend/src/controllers/user/auth.controller.js       (lockout)
backend/src/controllers/user/billing.controller.js    (OWNER-only gate)
backend/src/controllers/user/widget.controller.js     (full rewrite —
                                        versioning, granular decisions)
backend/src/controllers/public/webhook.controller.js  (state-machine
                                        dedup rewrite, chained audit)
backend/src/middleware/adminAuth.js   (delegates to roleGuard.js)
backend/src/middleware/rateLimit.js   (async-store support, fail-open)
backend/src/middleware/errorHandler.js (request-ID logging)
backend/src/jobs/scheduler.js         (distributed-lock wrapping)
backend/src/app.js                    (evidence routes, requestId,
                                        /ready endpoint)
backend/src/server.js                 (graceful shutdown)
backend/public/widget.js              (script-blocking SDK,
                                        NECESSARY-activation fix,
                                        client-submitted version/notice)
backend/.env.example                  (RAZORPAY_WEBHOOK_SECRET)
backend/package.json                  ("test" script)
```

---

## E. Database Schema Changes

31 models total (up from ~19 at the start of this multi-session
effort). New this session: `WidgetVersion`, `ConsentDecision`,
`ComplianceControl`, `Evidence`, `EvidenceVersion`, `Review`,
`Finding`, `Risk`, `Remediation`, `AccountLockout`, `SchedulerLock`.
Modified: `ConsentLog` (+`widgetVersionId`), `AuditLog`
(+`previousHash`/`hash`), `Company` (+`controls` back-relation),
`WebhookEvent` (`status` state machine — added in a prior pass, kept
here). All additive/nullable-or-defaulted — no destructive changes to
existing columns.

## F. Migration Instructions

**Local dev / this repo's current SQLite setup:**
```bash
cd backend
# if adopting this on a database that already has the OLD (pre-this-
# session) tables, tell Prisma the baseline is already applied:
npx prisma migrate resolve --applied 00000000000000_init
# otherwise, on a genuinely fresh database, this applies it directly:
npx prisma migrate deploy
```

**Production (PostgreSQL):** see
`prisma/migrations/POSTGRESQL_MIGRATION_NOTES.md` — short version:
switch the datasource provider, run `npx prisma migrate dev --name
init` in a networked environment to generate a real Postgres-native
migration (do not hand-adapt the SQLite file), then `npx prisma migrate
deploy` in CI/CD going forward.

**Verification already performed** `[VERIFIED]`:
```bash
python3 -c "
import sqlite3
conn = sqlite3.connect('/tmp/test.db')
conn.execute('PRAGMA foreign_keys=ON;')
conn.executescript(open('prisma/migrations/00000000000000_init/migration.sql').read())
conn.commit()
print('OK')
"
```
This was run for real — all 31 tables created successfully, foreign-key
enforcement confirmed (a bad insert correctly raised
`FOREIGN KEY constraint failed`), unique-constraint enforcement
confirmed (`UNIQUE constraint failed: Payment.razorpayOrderId`), and a
representative row was inserted through every table's real
relationships.

**Not verified** `[REQUIRES EXTERNAL INFRASTRUCTURE]`: the Prisma CLI
itself was never run in this environment (needs network to fetch its
query-engine binary), so `prisma validate`/`prisma migrate diff`
against this hand-written file hasn't happened. Run that in a networked
environment before fully trusting this as "what Prisma would have
generated."

## G. Test Results

```
$ npm test
...
# tests 86
# suites 0
# pass 86
# fail 0
# cancelled 0
# skipped 0
# todo 0
```
Run for real, in this session, immediately before writing this
document. All 104 non-test backend `.js` files (`src/` + `public/`)
pass `node --check` syntax validation.

**What these 86 tests actually cover** (real logic execution, not
mocked-away assertions): SSRF guard including the bracket-stripping
regression and decimal/octal/hex/userinfo bypass vectors; rate limiter
counting/windowing/fail-open behavior + Redis-shaped adapter against a
fake client implementing the real `incr`/`pexpire`/`pttl` contract;
webhook dedup state machine including concurrent-claim races and
crash-recovery, using a fake Prisma client with real
create/findUnique/updateMany semantics (including a simulated
`P2002` unique-constraint conflict); Razorpay signature verification
(webhook + payment) with real HMAC computation; the
`RazorpayConfirmedError`/`RazorpayAmbiguousError` classification;
audit hash-chain computation and tamper/break detection; distributed
scheduler lock including the concurrency race and lease-expiry
reclaim; file validation including a genuine magic-byte mismatch
("renamed .exe claiming to be a PDF"); local storage adapter including
path-traversal rejection; account-lockout progressive-backoff
calculation; admin role-guard logic + a data-driven check of the
actual route source files (not a hand-maintained description).

**What is NOT covered by these tests** `[NOT IMPLEMENTED]` /
`[REQUIRES EXTERNAL INFRASTRUCTURE]`: no test exercises a real Express
app + real Prisma client + real SQLite/Postgres database end-to-end
(would need `npm install`, unavailable here); no test hits a live
Razorpay sandbox; no test runs against a real Redis instance; no
browser/DOM test exists for `public/widget.js`'s script-activation DOM
manipulation (no jsdom/puppeteer installed) — that file was verified
by `node --check` (syntax) and manual trace-through only.

## H. Integration Test Results

The mega-prompt asked for full integration/E2E coverage (webhook 1-10,
refund 1-10, consent 1-11, authorization matrix) — this was **not**
fully built as literal end-to-end tests against a running server,
because that requires `npm install` (Express, Prisma, supertest or
similar), unavailable in this sandbox. What exists instead, and what
it substitutes for:

- The **webhook state-machine tests** (6 tests) functionally cover
  webhook items 3-8 from the requested list (duplicate, concurrent
  duplicate, processing failure, retry after FAILED, stale PROCESSING
  reclaim, already-PROCESSED) — via the fake-Prisma approach, not a
  running server.
- The **RBAC matrix tests** (5 tests) cover the "allowed role / denied
  role" half of the authorization requirement by reading the actual
  route source files; the "cross-tenant access" half is `[NOT
  IMPLEMENTED]` as an automated test — it was spot-checked by direct
  code review in earlier sessions (documented in
  `AUTHORIZATION_MATRIX.md`) but has no regression test.
- Refund items 1, 7, 9, 10 (successful refund, duplicate attempt,
  already-refunded, invalid state) are covered by the controller's own
  status checks (`if (payment.status !== 'PAID')` etc.) but have **no
  dedicated test** — `[NOT IMPLEMENTED]`.
- Consent items 1-6, 8-11 are covered by existing widget-controller
  logic (version validation, category filtering) but similarly have
  **no dedicated integration test** beyond the unit-level coverage
  already listed — `[NOT IMPLEMENTED]`.

**Self-audit found and fixed two real bugs** (see B.24 and B.25 above)
purely from re-reading the code after the fact — this is direct
evidence that a real, running-server integration test suite would
likely surface more, and its absence is a genuine gap, not a
formality.

## I. Remaining Limitations (honest, not glossed over)

`[NOT IMPLEMENTED]` — real feature builds, not quick fixes:
- Granular consent taxonomy has schema + basic API support
  (`ConsentDecision`), but no UI in `widget.js` for a visitor to make
  per-category choices (only Accept-all/Reject-all/Withdraw-all are
  exposed in the actual banner UI).
- Script-blocking SDK is real (the `type="text/plain"` pattern
  genuinely works and is browser-enforced) but requires the site owner
  to tag their own scripts — cannot retroactively block an untagged
  script or control third-party iframes.
- Admin impersonation — doesn't exist in the codebase; not invented
  this session per the mega-prompt's own instruction not to add
  dangerous shortcuts for a feature that isn't there.
- Malware scanning for evidence uploads — `scanForMalware()` is a
  clearly-labeled no-op integration point, not a working scanner.

`[REQUIRES EXTERNAL INFRASTRUCTURE]`:
- Real object storage (S3/GCS/Azure) for evidence — local-disk adapter
  works and is tested; production adapter needs a real cloud account.
- Redis for distributed rate limiting — the adapter is built and
  tested against a fake client; needs a real Redis instance + the
  `ioredis` package (`npm install`) to actually run in production.
- A real job queue (BullMQ, Temporal, cloud scheduler) beyond the
  DB-lock-based "don't run this twice" — sufficient for the immediate
  duplicate-execution problem, not a substitute for retries/backoff/
  dead-letter handling if that's needed later.
- PostgreSQL migration generation via the real Prisma CLI.

`[REQUIRES MANUAL VERIFICATION]`:
- Everything in Section G's "not covered" list.
- Live Razorpay webhook delivery (signature format, retry behavior,
  actual event payload shape) against a real Razorpay test-mode
  account.
- Graceful shutdown's actual behavior under a real SIGTERM from a
  process manager.

## J. Production Deployment Checklist

1. `npm install` in a networked environment; run `npm test` again there
   to confirm every test that could only be partially verified here.
2. Set `USER_JWT_SECRET`, `ADMIN_JWT_SECRET` (distinct, long, random),
   `NODE_ENV=production`, `DATABASE_URL` — app refuses to boot without
   valid values (see `utils/validateEnv.js`).
3. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
   `RAZORPAY_WEBHOOK_SECRET`; create the webhook in the Razorpay
   dashboard pointing at `/api/public/billing/webhook`, subscribed to
   `payment.captured`, `payment.failed`, `refund.processed`.
4. Generate and apply a real PostgreSQL migration (Section F).
5. If deploying more than one backend instance: configure a Redis
   instance and pass `createRedisStore(redisClient)` into the
   `rateLimit()` calls currently using the default in-memory store.
6. Configure `EVIDENCE_STORAGE_PATH` to a persistent volume at minimum,
   or swap `utils/storage.js` for a real object-storage adapter.
7. Point your orchestrator's liveness probe at `/api/public/health` and
   readiness probe at `/api/public/ready`; send `SIGTERM` on
   deploy/scale-down (already handled gracefully).
8. Confirm the webhook's raw-body HMAC verification against a real
   Razorpay test-mode payment end-to-end.

## K. Security Architecture Summary

Defense in depth across: SSRF-guarded outbound scanning (validated IP,
connect-by-IP not by re-resolved hostname); pinned-algorithm JWTs with
separate secrets per portal; two-layer brute-force protection
(in-memory rate limit + persistent progressive-backoff lockout); RBAC
enforced at the route layer with a source-code-verified matrix;
tenant isolation via `companyId` ownership checks on every resource
lookup; HMAC-verified, replay-safe, crash-safe webhook processing;
tamper-evident (not tamper-proof — see next section) audit logging;
validated + path-traversal-safe file storage.

## L. Compliance Architecture Summary

`ComplianceControl -> Evidence -> EvidenceVersion -> Review` and
`Finding -> Risk`/`Remediation` model a real GRC evidence chain,
wired to functioning (if minimal) tenant-isolated, role-gated API
endpoints — not just schema. Consent evidence now carries an immutable
server-side `WidgetVersion` reference alongside the earlier
client-submitted snapshot, with product copy corrected to describe
this as "evidence," not "legal proof." Generated privacy-policy and
certificate documents carry explicit `[CONFIRM]`/self-assessment
framing rather than asserting unverified facts.

## M. Known Risks

- The audit-log hash chain has a documented concurrent-write race
  (two simultaneous writes can both read the same "latest" hash,
  producing a fork) — an early-warning tool (`verifyChain()`), not a
  cryptographic guarantee.
- The hash chain itself does not defend against a fully-trusted DB
  administrator rewriting history consistently — documented, not
  hidden.
- Local file storage is not production-appropriate at scale/for
  durability — works correctly, but a real object store is the
  intended next step.
- The Redis rate-limit adapter's logic is tested; its actual behavior
  against a real network-attached Redis instance is not.
- No integration test exercises the real Express+Prisma stack end to
  end — every test in this session runs against either pure logic or a
  faithful-but-fake Prisma client.

## N. Recommended Future Improvements (priority order)

1. Run this entire test suite + a real integration suite in a
   networked environment; treat any failure there as higher-priority
   than anything else on this list.
2. Real object storage + malware scanning for evidence uploads.
3. Granular consent UI in `widget.js` (schema/API already support it).
4. Expand the RBAC matrix's automated tests to cover cross-tenant
   access attempts, not just role-name checks.
5. A real job queue if scheduled-job needs grow beyond "don't run this
   twice" (retries, backoff, observability).
6. External anchor for the audit-log hash chain (periodic checkpoint
   published somewhere the DB admin doesn't also control) if true
   tamper-proofing (not just tamper-evidence) becomes a requirement.
