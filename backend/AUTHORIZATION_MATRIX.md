# RBAC / Authorization Matrix

Generated from an actual line-by-line audit of every file in
`src/routes/admin/*.routes.js` and `src/routes/user/*.routes.js` in
this session — not written from memory. The admin portion is backed by
a regression test (`middleware/__tests__/roleGuard.test.js`, "RBAC
MATRIX" tests) that reads the real route source files, so a future edit
that accidentally removes a role guard fails a test rather than
silently regressing.

## Roles

**Admin portal** (`Admin.role`): `SUPER_ADMIN`, `SUPPORT`, `SALES`, `DPO`
**User portal** (`User.role`): `OWNER`, `STAFF`
**Public**: unauthenticated (widget config/consent, health check, Razorpay webhook)

Every admin route requires `adminAuth` (valid admin JWT) at minimum;
every user route requires `userAuth` (valid user JWT) at minimum — both
enforced at the `app.use()` mount level in `app.js`, not per-route. The
matrix below is about what's required **beyond** that baseline.

## Admin portal

| Resource | Route(s) | Additional role restriction | Notes |
|---|---|---|---|
| Admin login | `POST /api/admin/auth/login` | None (public) | Rate-limited per-account + per-IP; persistent DB-backed lockout |
| Billing — list/refund/change-plan | `POST,GET /api/admin/billing/*` | `SUPER_ADMIN` only | Refunds move real money; plan changes alter entitlements |
| Audit logs | `GET /api/admin/audit-logs` | `SUPER_ADMIN` only | Contains refund/plan-change/staff-removal history |
| Companies — list | `GET /api/admin/companies` | None beyond `adminAuth` | Aggregate list (name/plan/counts) — reasonable for all roles (support/sales triage) |
| Companies — detail | `GET /api/admin/companies/:id` | `SUPER_ADMIN`, `DPO`, `SUPPORT` | Excludes `SALES` — detail includes user emails, breach records, data-rights requests |
| Dashboard metrics | `GET /api/admin/dashboard/metrics` | None beyond `adminAuth` | Verified aggregate-only (counts, plan breakdown, avg score) — no per-company or personal data, so open access is appropriate |
| DPO chat | `GET,POST /api/admin/dpo-chat/*` | `DPO`, `SUPER_ADMIN` only | Excludes `SUPPORT`/`SALES` — confidential customer privacy conversations |
| Evidence review | `POST /api/admin/evidence/:id/review` | `SUPER_ADMIN`, `DPO`, `SUPPORT` | Excludes `SALES` — compliance evidence isn't a sales concern |
| Support tickets | `GET,POST,PATCH /api/admin/tickets/*` | None beyond `adminAuth` | Open to all roles — tickets are inherently a shared support function |

## User portal

| Resource | Route(s) | Additional role restriction | Notes |
|---|---|---|---|
| Team invite/remove | `POST /invite`, `DELETE /:userId` under `/api/user/team` | `OWNER` only | Enforced in controller (`team.controller.js`) |
| Billing — create order | `POST /api/user/billing/create-order` | `OWNER` only | **Fixed this session** — was previously open to any STAFF member; inconsistent with the team-management pattern above, since it also commits the company to spend money |
| Billing — verify/invoices | `POST /verify`, `GET /invoices` under `/api/user/billing` | None beyond tenant scoping | Verify only transitions a payment this company already created (tenant-checked via `companyId`); invoices are read-only |
| Everything else (compliance checklist, documents, widget, evidence, security scans, breach reports, data rights, data map, DPO chat, notifications, profile, tickets, training, vendor questionnaire) | various | None beyond `OWNER`/`STAFF` both allowed + tenant scoping | These are treated as shared company-workspace actions in the current 2-role model — any authenticated member of the company can use them, scoped to their own `companyId` only (verified via `resource.companyId === req.user.companyId` checks in each controller) |

## Known limitation: coarse role granularity

The user portal has exactly two roles (`OWNER`, `STAFF`) and the admin
portal has four (`SUPER_ADMIN`, `SUPPORT`, `SALES`, `DPO`). The original
mega-prompt's suggested matrix additionally listed
`COMPLIANCE_MANAGER`/`SECURITY_MANAGER`/`FINANCE`/`COMPANY_MEMBER` etc.
— those do **not** exist in this codebase and were not added this
session. Introducing them is a real product/schema decision (new enum
values, new UI for assigning them, decisions about exactly which of
the ~25 user-portal endpoints each new role should reach) rather than
a mechanical fix, and wasn't attempted here. Every route above is
accurately described for the roles that **do** exist today.

## Tenant isolation (cross-cutting, not a "role" but load-bearing)

Every user-portal controller that reads/writes a specific resource by
ID checks `resource.companyId === req.user.companyId` before acting —
spot-checked in earlier sessions across `dataRights`, `breach`,
`documents`, `vendorQuestionnaire`, `ticket`, `widget`, and confirmed
again this session for the new `evidence.controller.js`. This is what
actually prevents Company A's authenticated user from reading/writing
Company B's data by guessing/enumerating IDs (IDOR) — role checks alone
wouldn't catch that, since both companies' users likely share the same
role (`OWNER` or `STAFF`).

## WebSocket / socket layer

`sockets/chatSocket.js`'s `join-company` and `send-message` (admin
branch) both require `['DPO', 'SUPER_ADMIN']`, mirroring the REST DPO
chat restriction above — verified consistent (fixed in an earlier pass
in this session's history, re-confirmed present in the current code).
