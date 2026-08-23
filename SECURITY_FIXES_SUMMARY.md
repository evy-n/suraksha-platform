# SuRaksha — Security Fix Pass (this session)

## Environment constraint (read this first)
This session had **no network access** — `npm install`, Prisma, and the
full app/test suite could not be run. Every fix below was verified with
`node --check` (syntax) on all ~65 backend source files, and with
**Node's built-in `node --test` runner** (20/20 tests passing, zero npm
packages required) for every new piece of logic. Anything that needed
an actual npm dependency (jsonwebtoken, express, prisma) to execute
could only be syntax-checked, not runtime-tested, in this sandbox —
run `npm install && npm test` in a networked environment to confirm
those paths end-to-end.

This was a scoped, honest pass on the highest-impact issues in a
~9,700-line codebase — not a claim that all 100 sections of the
original brief are complete. See "Not done" at the bottom.

## Fixed, with real tests (`backend/src/**/__tests__/*.test.js`)

1. **Critical SSRF in the security scanner** (`utils/ssrfGuard.js`, new)
   `securityScanner.js` and `deepScanChecks.js` took a user-supplied URL
   and opened raw TCP/TLS/HTTP connections to it — including an 8-port
   scan — with no validation. Any authenticated user could scan
   `169.254.169.254` (cloud metadata), `127.0.0.1`, `10.x.x.x`, etc.
   Fix: resolve the hostname once, reject if any resolved IP is
   private/loopback/link-local/reserved, and connect every subsequent
   check to that **validated IP directly** (not by re-resolving the
   hostname) — this also closes DNS rebinding. Verified live against
   `runSecurityScan()` itself, not just the guard in isolation.

2. **JWT algorithm not pinned** (`utils/jwt.js`, `utils/supabaseAuth.js`)
   All `jwt.verify()` calls now pass `algorithms: ['HS256']` explicitly.

3. **No rate limiting anywhere** (`middleware/rateLimit.js`, new — no
   external dependency, in-memory, unit-tested)
   Applied to: user login (per-account key defeats IP rotation, plus a
   looser per-IP cap), signup, admin login, the scan endpoint (also the
   abuse vector for #1), and the public consent-widget endpoints.
   Documented as single-instance/in-memory; a Redis-backed store is the
   natural upgrade for multi-instance deployment (interface left small
   on purpose to make that swap easy).

4. **DPO chat had no role check** — any admin (including SUPPORT/SALES)
   could read or post into *any* company's confidential DPO
   conversation, via both the REST API and the WebSocket layer, just by
   knowing/guessing a `companyId`. Added `requireAdminRole()` and gated
   the REST routes (`routes/admin/dpoChat.routes.js`) and the socket
   `join-company`/`send-message` handlers (`sockets/chatSocket.js`) to
   `DPO`/`SUPER_ADMIN` only.

5. **Startup secret validation** (`utils/validateEnv.js`, new) — the
   app now refuses to boot in production if `USER_JWT_SECRET` /
   `ADMIN_JWT_SECRET` / `DATABASE_URL` are missing, if a secret is still
   the `.env.example` placeholder value, or if the user/admin JWT
   secrets are identical (which would defeat the entire "separate login
   systems" design). Warning-only outside production.

6. Basic API security headers (`middleware/secureHeaders.js`, no new
   dependency), an explicit 1 MB JSON body-size cap, and the invited-
   staff `devOnlyTempPassword` field is now stripped in production
   (`controllers/user/team.controller.js`).

## Spot-checked, found solid — not changed
Tenant isolation across `dataRights`, `breach`, `documents`,
`vendorQuestionnaire`, and `ticket` controllers: every lookup-by-ID
already checks `resource.companyId === req.user.companyId` before
returning data. Razorpay signature verification uses HMAC-SHA256
correctly and rejects on mismatch. Widget public endpoints correctly
scope consent logs by `widgetCode`/`companyId`.

## Not done in this pass (real gaps, prioritized)
Given the scope of the original 100-section brief vs. one session, these
remain — roughly in order of what I'd tackle next:

1. **Razorpay webhook handler** — billing only activates via the
   frontend-initiated `/verify` call; there's no `/webhook` endpoint
   with its own signature check, so a payment where the user closes the
   tab mid-flow never reconciles. Needs a webhook route + idempotent
   handler keyed on Razorpay's event ID.
2. **No automated test suite beyond what I added** — no integration/E2E
   tests against real Express+Prisma (couldn't install deps here to
   write ones that would actually run).
3. **Login has no persistent lockout** — the new rate limiter mitigates
   brute force, but it's in-memory/per-process, not a durable
   account-lockout record.
4. **File upload security, exports, admin impersonation, background
   job queue, CI/CD, trust center page** — not present in the codebase
   at all yet; each is a real build, not a fix.
5. **RBAC is coarser than the brief's proposed role set** — Admin has
   4 roles (SUPER_ADMIN/SUPPORT/DPO/SALES), User has 2 (OWNER/STAFF).
   Expanding to COMPLIANCE_MANAGER/SECURITY_MANAGER/FINANCE etc. is a
   schema + UI change, not attempted here.
6. Legal-content architecture, evidence-graph modeling, continuous-
   compliance scheduling, and the vendor-questionnaire/report polish
   items in the brief are still at their original scope.

---

## Second pass — response to external review

A second reviewer read the first pass's summary and the actual diff,
confirmed the fixes above were real (re-ran `node --test`: 20/20 pass),
and correctly identified additional gaps. Here's what was verified and
fixed in this pass, and what's now newly documented as still open.

### Fixed (all real, in the code, re-verified — 25/25 tests pass)

1. **Admin billing had no role restriction** (confirmed valid — a real
   miss in the first pass, same bug class as the DPO chat fix). Any
   authenticated admin (SALES/SUPPORT included) could list all
   payments, issue real Razorpay refunds, and change any company's
   plan. `routes/admin/billing.routes.js` now requires `SUPER_ADMIN`.
2. **Admin audit logs had no role restriction** — now `SUPER_ADMIN`
   only (`routes/admin/auditLog.routes.js`).
3. **Admin company detail view had no role restriction** — the detail
   endpoint (user emails, breach records, data-rights requests) is now
   restricted to `SUPER_ADMIN`/`DPO`/`SUPPORT`; the list view (name/
   plan/counts) stays open to all admin roles since it's needed for
   routine support/sales triage.
4. **Billing audit trail was fire-and-forget and non-atomic** — refund
   and plan-change now write their business update and audit-log entry
   in one `prisma.$transaction`, so a failed audit write can no longer
   silently leave a refund/plan-change with zero accountability trail.
5. **Payment `/verify` wasn't idempotent against a real state machine**
   — it now checks the payment's current status before transitioning
   (`CREATED → PAID` only; a repeat call on an already-PAID order is a
   safe no-op; any other status returns 409), and wraps the payment
   update + subscription upsert in one transaction.
6. **Razorpay webhook was completely missing** (confirmed valid — I'd
   flagged this as a known gap in the first pass; it's now built).
   Added `POST /api/public/billing/webhook`, HMAC-verified against
   `RAZORPAY_WEBHOOK_SECRET` over the *raw* request body (captured via
   `express.json({ verify })` in `app.js`), idempotent against the same
   `Payment.status` state machine as `/verify`. Tested for real with
   5 tests covering valid signature, forged signature, tampered body,
   missing secret (fails closed), and missing fields.
7. **`npm test` was not wired up** (confirmed valid — genuinely
   embarrassing catch; I'd told you to run it without checking the
   script existed). `package.json` now has `"test": "node --test"`;
   confirmed by actually running `npm test` (not just `node --test`).
8. **Breach-report deadline was a bare magic number** — moved to
   `config/regulatoryRequirements.js` with a citation, review date, and
   disclaimer, so it's one place to update instead of a number buried
   in a controller. This is a small step toward the "maintainable
   regulatory layer" the original brief asked for, not that full engine.
9. **Generated Privacy Policy PDF asserted unverified facts** about the
   company's actual practices ("we do not sell data", "we implement
   reasonable security safeguards", "30 days" grievance SLA) as if
   confirmed. Now carries a visible DRAFT/REVIEW-REQUIRED notice, the
   three risk sections are marked `[CONFIRM]`, and a footer disclaimer
   states this is a template, not a verified statement.
10. **Compliance certificate wording risked being read as independent
    certification.** Renamed to "SuRaksha Compliance Readiness
    Assessment," reworded to "self-assessment... not an independent
    audit, legal certification, or regulatory approval."
11. **Consent records couldn't say what policy version was in effect**
    when given, and there was no withdrawal path. Added
    `ConsentWidget.policyVersion` / `ConsentLog.policyVersion`
    (additive, backward-compatible schema fields — needs a migration
    run, see checklist), `WITHDRAW` as a valid consent action, and
    updated the embeddable `widget.js` to re-prompt visitors when
    `policyVersion` changes and to show a persistent "Manage cookie
    preferences" control so withdrawal is as easy as consenting.

### Reviewed and correctly still open (not fixed this pass — real work, not a quick patch)

The reviewer's other findings are valid and are **not** addressed yet:
persistent (DB-backed) account lockout beyond the in-memory rate
limiter; full multi-purpose/category consent taxonomy (only version +
withdrawal were added, not granular purposes); a real evidence-graph
model connecting control→evidence→owner→risk→action; file upload
security (no upload feature exists yet at all); a distributed
scheduler/queue for multi-instance deployments (current scheduler is
`setInterval`-based, single-process); durable/immutable audit-log
storage beyond a normal DB table; and the broader RBAC role expansion
(`COMPLIANCE_MANAGER`, `SECURITY_MANAGER`, `FINANCE`, etc.) beyond the
current 4 admin / 2 user roles. Each of these is a genuine feature
build, not something to claim "done" without actually building it.

---

## Third pass — response to a second external review

A third reviewer independently extracted the ZIP, ran `npm test`
(confirmed 25/25), and checked the second pass's claims against the
actual diff. Several findings were valid and are fixed below; others
are correctly still open and are now explicitly documented as such
rather than left implicit.

### Fixed (in the code — see caveat on testing below)

1. **Refund wasn't actually atomic across systems** (confirmed valid —
   important, well-reasoned catch). The previous `prisma.$transaction`
   only made the *local* DB write atomic; it never could make "Razorpay
   confirms the refund" and "our DB records it" one atomic operation,
   since those are two different systems and a DB transaction can't
   span both. Fixed by being honest about that: `admin/billing.controller.js`
   now marks the payment `REFUND_PENDING` *before* calling Razorpay
   (so a crash after a successful Razorpay call never leaves the
   payment silently showing `PAID`), and the Razorpay `refund.processed`
   webhook is now the actual reconciling source of truth that moves
   `REFUND_PENDING → REFUNDED` — correctly even if the direct DB write
   right after the Razorpay call happens to fail. Added `REFUND_PENDING`
   to `Payment.status` (schema change, needs migration — see checklist).

2. **Webhook idempotency was check-then-write, not a real dedup**
   (confirmed valid — this was a genuine gap, not just a nitpick: two
   concurrent webhook retries could both read `status === CREATED`
   before either wrote `PAID`). Added a `WebhookEvent` model with a
   `dedupeKey` **unique constraint** computed from a SHA-256 hash of the
   raw webhook body. The handler now does an `INSERT` into that table
   *first* — the database itself guarantees only one concurrent request
   can win, and the loser is correctly treated as a duplicate rather
   than reprocessed. (Deliberately hashes the raw body instead of
   trusting a specific Razorpay event-ID field name/presence I can't
   verify without network access to Razorpay's current docs.)

3. **Webhook reconciliation's audit write was fire-and-forget** —
   payment/subscription update + audit log are now one
   `prisma.$transaction` in `webhook.controller.js`, same pattern as
   the admin billing controller from the second pass.

4. **No `policyVersion` bump workflow existed** (confirmed valid —
   correctly called out as the gap left over from the second pass).
   Added `PATCH /api/user/widget/:widgetId` (`bannerText`, `themeColor`,
   `bumpPolicyVersion`) so a company can actually increment the version
   when they materially change their notice — this is what makes the
   widget's re-prompt-on-version-change logic (added last pass)
   reachable in practice, not just theoretically wired up.

5. **Consent record didn't preserve what was actually shown** — added
   `ConsentLog.noticeTextSnapshot`, storing the exact `bannerText` at
   the moment of the event, alongside the existing `policyVersion`
   snapshot. If a company edits the banner without remembering to bump
   `policyVersion`, this is the fallback evidence of what was actually
   presented.

6. **`visitorId` used `Math.random()`**, not collision-resistant at
   scale for an anonymous ID that underlies compliance evidence.
   `widget.js` now uses `crypto.randomUUID()` (falling back to the old
   method only on very old browsers without it).

7. **"Withdrawal" was event-recording only, not enforcement** — this
   was already true and is a legitimate limitation, not something a
   frontend widget can fully solve (SuRaksha cannot know what
   third-party scripts a customer's site loads, let alone control
   them). Rather than leave that implicit, `widget.js` now: (a) states
   the limitation explicitly in its header comment, and (b) provides a
   *real, usable* integration point — `window.SurakshaConsent.getStatus()`
   and a `suraksha:consent` DOM event — so a company's own analytics/
   marketing scripts can genuinely gate themselves on consent state.
   That is still integration work the company has to do; it is not
   automatic script-blocking, and is documented as such rather than
   oversold.

### Explicitly NOT tested this pass (be aware)

Items 1–3 above (refund state machine, webhook dedup, webhook audit
transaction) all require a live Prisma/database connection to exercise
end-to-end — `WebhookEvent.create()`, `$transaction`, and unique-
constraint conflict handling can't be meaningfully unit-tested with
Node's built-in test runner the way the pure-logic signature checks
were. I verified these with `node --check` (syntax) and careful manual
trace-through of the logic, but **not** with a running database in
this sandbox. Run the E2E "Billing → order → payment → verify → webhook
→ cancellation/refund" journey from the original brief in a real
environment before trusting this in production.

### Reviewed and correctly still open (unchanged from second pass, reconfirmed valid)

Full multi-purpose/category consent taxonomy (only version +
withdrawal-event tracking exist — no granular Necessary/Analytics/
Marketing/Functional purposes yet); real script-level consent
enforcement (see item 7 above — an integration hook now exists, but
SuRaksha itself still cannot block third-party scripts); persistent
DB-backed account lockout; evidence/control/risk/action data model;
secure file/evidence upload system (doesn't exist yet); distributed
job queue/scheduler for multi-instance deployment; Redis-backed rate
limiting; durable/immutable audit-log storage; PostgreSQL migration
files (schema has grown across three passes now with no
`prisma/migrations/` directory generated — see checklist below); full
RBAC role matrix beyond the current 4 admin / 2 user roles; DSR/
data-retention workflow depth; production observability/backups.

---

## Fourth pass — response to a third external review (two real bugs found IN this session's own fixes)

A third reviewer independently ran `npm test` (confirmed 25/25 at that
point) and then read the actual refund/webhook code closely enough to
find two genuine bugs **in fixes I'd made in the second/third passes**
— not pre-existing issues, but new bugs introduced while fixing the
previous ones. Both were valid, both are now fixed and covered by new
tests (25 → 34 tests, all passing).

### Bug 1 (HIGH): webhook dedup marked events "handled" before they were actually processed

**The bug:** the third-pass webhook handler inserted the `WebhookEvent`
dedup row, THEN processed the event. If processing failed after a
successful insert (e.g. a transient DB error), the row was left behind
with no record that processing had failed. Because `dedupeKey` is
unique, Razorpay's retry of the same webhook hit the constraint,
was treated as "duplicate, already handled," and got a 200 — the event
was **never actually processed**, permanently, even though nothing
had actually succeeded. A payment could show captured at Razorpay
while SuRaksha silently never reconciled it, with no further retries
ever attempted.

**The fix:** `WebhookEvent` now has a real `status` field
(`PROCESSING → PROCESSED` on success, `PROCESSING → FAILED` on a
processing error) instead of existence-of-row being the only signal.
`claimWebhookEvent()` in `webhook.controller.js` only treats
`status === 'PROCESSED'` as "nothing to do" — a `FAILED` row, or a
`PROCESSING` row stuck longer than 2 minutes (implying the process
crashed before it could mark `FAILED`), is reclaimed and reprocessed.
Concurrent reclaim attempts are resolved via a conditional
`updateMany` (only one can match the still-`FAILED`/stale row and win).

Covered by 6 new tests in `controllers/public/__tests__/webhook.test.js`,
including one that **reproduces the exact bug** (claim → mark FAILED →
retry must be reclaimable, not permanently stuck) using a real
in-memory fake of the Prisma calls `claimWebhookEvent()` makes
(`@prisma/client` isn't installed in this sandbox, so this fake — with
real create/findUnique/updateMany semantics including a simulated
unique-constraint conflict — is what makes this genuinely testable
without a live database, injected via `require.cache` so the actual
function under test runs unmodified).

### Bug 2 (HIGH): refund error handling assumed "any Razorpay API error means the refund didn't happen"

**The bug:** on any error from the Razorpay refund call — including a
network timeout or a Razorpay 5xx — the code reverted the payment from
`REFUND_PENDING` back to `PAID`, on the reasoning "we know for certain
no refund was issued." That reasoning is false for a timeout: Razorpay
may have processed the refund and the confirmation response was simply
lost in transit. Reverting to `PAID` in that case invites a real
double-refund if an admin (reasonably, seeing status `PAID` again)
retries.

**The fix:** `utils/razorpay.js`'s `razorpayRequest()` now classifies
every failure as either `RazorpayConfirmedError` (Razorpay explicitly
rejected the request with a 4xx, or the request was never even sent —
e.g. missing API keys — so the operation definitely did not happen) or
`RazorpayAmbiguousError` (timeout, network error, or a Razorpay 5xx —
outcome genuinely unknown). `admin/billing.controller.js`'s
`issueRefund()` only reverts to `PAID` on a confirmed rejection; on an
ambiguous outcome it leaves the payment at `REFUND_PENDING` and
returns a 502 telling the admin explicitly not to retry immediately —
the `refund.processed` webhook (fixed in Bug 1 above, so it can no
longer silently fail to process) is what correctly resolves
`REFUND_PENDING → REFUNDED` if the refund did in fact go through.

Covered by 3 new tests confirming the two error classes carry the
right `.confirmed` flag (the flag the controller branches on) — full
end-to-end coverage of an actual Razorpay 5xx/timeout would need a
live network call or a local HTTPS test server standing in for
`api.razorpay.com`, which `razorpayRequest()`'s hardcoded hostname
doesn't currently support redirecting in tests; noted as a real gap
rather than glossed over.

### Also fixed (from the same review, lower severity)

- **`policyVersion` wasn't actually sent by the widget client** — a
  parameter existed in the code (`reportConsentEvent(action,
  policyVersion)`) but was never included in the request body, so the
  server was always re-reading the widget's *current* live
  `policyVersion`/`bannerText` rather than what the visitor actually
  saw at click-time. If a company bumped `policyVersion` between a
  visitor's page load and their click, that visitor's decision would
  be mis-recorded against a notice they never saw. Fixed: `widget.js`
  now captures and sends the exact `policyVersion` and rendered banner
  text from click-time; `widget.controller.js`'s `logConsent()`
  prefers these client-submitted values (validated — must be a
  positive integer no greater than the widget's current version, so a
  client can't claim to have consented to a version that doesn't exist
  yet) and falls back to live widget state only if the client didn't
  send anything (keeps old cached copies of `widget.js` on customer
  sites working).
- **Product-copy overstatement** — schema/controller comments called
  the consent log "ASLI COMPLIANCE PROOF" / "legally-relevant record."
  Reworded to "consent evidence record," with an explicit note that
  legal sufficiency depends on factors (notice clarity, freely-given
  consent, lawfulness of the underlying processing) a database row
  can't certify by itself.

### Explicitly NOT resolved by this pass (be aware)

The reviewer's remaining "MUST FIX NEXT" items beyond the two bugs
above — the full consent taxonomy, real script-blocking enforcement,
the evidence/control/risk model, file uploads, immutable audit
storage, distributed scheduler, Redis rate limiting, deeper RBAC, and
the still-missing `prisma/migrations/` directory — are unchanged from
the third-pass summary above. They're real feature builds, not bug
fixes, and weren't in scope for "fix the bugs a reviewer just found."

---

## Production checklist (updated)
- Set real `USER_JWT_SECRET`/`ADMIN_JWT_SECRET` (distinct, long, random)
  and `NODE_ENV=production` — the app refuses to boot without them.
- Set `RAZORPAY_WEBHOOK_SECRET` and create the webhook in the Razorpay
  dashboard, subscribed to `payment.captured`, `payment.failed`, and
  `refund.processed` (see `.env.example`) — the endpoint fails closed
  without it.
- **Run a migration before deploying** — `prisma/schema.prisma` has
  accumulated real changes across this session (`Payment.REFUND_PENDING`
  status, `ConsentWidget.policyVersion`, `ConsentLog.policyVersion` +
  `noticeTextSnapshot`, the `WebhookEvent` model with its `status` +
  `updatedAt` fields) with no `prisma/migrations/` directory in this
  ZIP. Run `npx prisma migrate dev --name security-hardening-passes`
  (or `npx prisma db push` if this project isn't using migration
  history yet) yourself — I have no network/DB access in this sandbox
  to generate or verify a real migration file, and fabricating one
  without being able to run it against an actual database would be
  worse than leaving this as an explicit manual step.
- Switch the datasource provider to `postgresql` for production.
- Run `npm install && npm test` AND exercise the billing/webhook flow
  against a real (or Razorpay test-mode) environment — see "Explicitly
  NOT tested this pass" above.
