// =====================================================================
// EXPRESS APP SETUP
// Yeh file dikhati hai poora API kaise organized hai. Do "zones" hain:
//
//   /api/user/*   → User Portal (MSME owners) — userAuth middleware
//   /api/admin/*  → Admin Portal (internal team) — adminAuth middleware
//   /api/public/* → Bina login ke accessible (widget config, health check)
//
// Dono protected zones alag JWT secrets use karte hain (dekho utils/jwt.js),
// isliye yeh genuinely do separate login systems hain, sirf naam se nahi.
//
// CORS — DO ALAG POLICIES:
//   /api/user/* aur /api/admin/*  → sirf humare apne frontend apps
//                                    (user-portal, admin-portal) access
//                                    kar sakte hain (origin whitelist)
//   /api/public/* aur /widget.js  → KISI BHI website se call ho sakta
//                                    hai — kyunki yeh end-customer ki
//                                    website (jo humari nahi hai) se
//                                    load hone wala consent widget hai
// =====================================================================
const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const errorHandler = require('./middleware/errorHandler');
const userAuth = require('./middleware/userAuth');
const { adminAuth } = require('./middleware/adminAuth');
const secureHeaders = require('./middleware/secureHeaders');
const requestId = require('./middleware/requestId');
const { rateLimit } = require('./middleware/rateLimit');

// ---- USER routes ----
const userAuthRoutes = require('./routes/user/auth.routes');
const companyRoutes = require('./routes/user/company.routes');
const complianceRoutes = require('./routes/user/compliance.routes');
const documentsRoutes = require('./routes/user/documents.routes');
const widgetRoutes = require('./routes/user/widget.routes');
const dataRightsRoutes = require('./routes/user/dataRights.routes');
const breachRoutes = require('./routes/user/breach.routes');
const securityRoutes = require('./routes/user/security.routes');
const billingRoutes = require('./routes/user/billing.routes');
const notificationSettingsRoutes = require('./routes/user/notificationSettings.routes');
const dpoChatRoutes = require('./routes/user/dpoChat.routes');
const dataMapRoutes = require('./routes/user/dataMap.routes');
const teamRoutes = require('./routes/user/team.routes');
const ticketRoutes = require('./routes/user/ticket.routes');
const trainingRoutes = require('./routes/user/training.routes');
const vendorQuestionnaireRoutes = require('./routes/user/vendorQuestionnaire.routes');
const profileRoutes = require('./routes/user/profile.routes');
const evidenceRoutes = require('./routes/user/evidence.routes');

// ---- ADMIN routes ----
const adminAuthRoutes = require('./routes/admin/auth.routes');
const adminCompaniesRoutes = require('./routes/admin/companies.routes');
const adminDashboardRoutes = require('./routes/admin/dashboard.routes');
const adminDpoChatRoutes = require('./routes/admin/dpoChat.routes');
const adminBillingRoutes = require('./routes/admin/billing.routes');
const adminTicketRoutes = require('./routes/admin/ticket.routes');
const adminAuditLogRoutes = require('./routes/admin/auditLog.routes');
const adminEvidenceRoutes = require('./routes/admin/evidence.routes');

// ---- PUBLIC (no auth) ----
const { getPublicWidgetConfig, logConsent } = require('./controllers/user/widget.controller');
const { handleRazorpayWebhook } = require('./controllers/public/webhook.controller');

const app = express();
app.use(secureHeaders);
app.use(requestId);
// Explicit body size cap — express.json() defaults to 100kb already,
// but pin it here so it's an intentional, documented limit rather than
// an implicit default (protects against oversized-payload abuse on
// every JSON endpoint).
// `verify` captures the exact raw request bytes onto req.rawBody —
// needed by the Razorpay webhook handler below, since HMAC signature
// verification must run over the raw bytes Razorpay actually signed,
// not a re-serialized copy of the parsed JSON (which can legitimately
// differ byte-for-byte and would break a valid signature).
app.use(express.json({ limit: '1mb', verify: (req, res, buf) => { req.rawBody = buf; } }));

const restrictedCors = cors({
  origin: [process.env.USER_PORTAL_URL, process.env.ADMIN_PORTAL_URL],
  credentials: true,
});

// Permissive CORS — jaanbujh kar "*" hai, kyunki widget.js kisi bhi
// third-party (end-customer) website se load/call hoga, jiska origin
// hume pehle se pata nahi ho sakta
const openCors = cors({ origin: '*' });

// ---------------------------------------------------------------------
// STATIC FILE — widget.js
// Yeh woh actual script hai jo companies apni website mein embed karti
// hain. Backend hi ise serve karta hai (production mein CDN pe move
// kar sakte ho, logic same rahega).
// ---------------------------------------------------------------------
// Note: express.static ko ek DIRECTORY chahiye (file nahi) — isliye poore
// "public" folder ko static-serve karte hain. Andar sirf widget.js hai,
// isliye URL ban jata hai: http://localhost:4000/widget.js
app.use(openCors, express.static(path.join(__dirname, '..', 'public')));

// ---------------------------------------------------------------------
// PUBLIC ROUTES — /api/public/*
// ---------------------------------------------------------------------
// LIVENESS — "is the process up and responding at all." Deliberately
// does not touch the database, so a slow/unreachable DB doesn't make
// an orchestrator (Kubernetes, etc.) think the whole process is dead
// and kill it — that's what /ready below is for.
app.get('/api/public/health', openCors, (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// READINESS — "can this instance actually serve real requests right
// now." Checks DB connectivity with a trivial query; an orchestrator
// should stop ROUTING traffic here (not necessarily kill the process)
// if this returns 503 — e.g. during a DB failover or migration.
app.get('/api/public/ready', openCors, async (req, res) => {
  try {
    await require('./config/db').$queryRaw`SELECT 1`;
    res.json({ status: 'ready', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'not_ready', error: 'Database is not reachable.' });
  }
});

// These two run on the open internet with no auth at all (by design —
// they're called from third-party company websites), so they get their
// own rate limits keyed by IP + widgetCode, separate from the
// restricted-CORS zones below.
const widgetConfigLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, message: 'Too many requests.' });
const consentLogLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, keyFn: (req) => `${req.ip}:${req.params.widgetCode}`, message: 'Too many consent submissions from this source.' });

app.get('/api/public/widget/:widgetCode', openCors, widgetConfigLimiter, getPublicWidgetConfig);
app.post('/api/public/widget/:widgetCode/consent', openCors, consentLogLimiter, logConsent);

// Razorpay webhook — server-to-server, no browser CORS applicable, but
// harmless to leave open. Trust comes entirely from the HMAC signature
// check inside the handler, never from the caller's origin/IP. Rate
// limited generously (this is legitimate high-volume traffic from one
// trusted-but-unauthenticated source, not a per-user endpoint).
const webhookLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, message: 'Too many webhook requests.' });
app.post('/api/public/billing/webhook', openCors, webhookLimiter, handleRazorpayWebhook);

// ---------------------------------------------------------------------
// USER ZONE — /api/user/*
// Auth routes (signup/login) khud public hain, baaki sab userAuth se
// protected hain
// ---------------------------------------------------------------------
app.use('/api/user/auth', restrictedCors, userAuthRoutes);
app.use('/api/user/company', restrictedCors, userAuth, companyRoutes);
app.use('/api/user/compliance', restrictedCors, userAuth, complianceRoutes);
app.use('/api/user/documents', restrictedCors, userAuth, documentsRoutes);
app.use('/api/user/widget', restrictedCors, userAuth, widgetRoutes);
app.use('/api/user/data-rights', restrictedCors, userAuth, dataRightsRoutes);
app.use('/api/user/breach', restrictedCors, userAuth, breachRoutes);
app.use('/api/user/security', restrictedCors, userAuth, securityRoutes);
app.use('/api/user/billing', restrictedCors, userAuth, billingRoutes);
app.use('/api/user/notifications', restrictedCors, userAuth, notificationSettingsRoutes);
app.use('/api/user/dpo-chat', restrictedCors, userAuth, dpoChatRoutes);
app.use('/api/user/data-map', restrictedCors, userAuth, dataMapRoutes);
app.use('/api/user/team', restrictedCors, userAuth, teamRoutes);
app.use('/api/user/tickets', restrictedCors, userAuth, ticketRoutes);
app.use('/api/user/training', restrictedCors, userAuth, trainingRoutes);
app.use('/api/user/vendor-questionnaire', restrictedCors, userAuth, vendorQuestionnaireRoutes);
app.use('/api/user/profile', restrictedCors, userAuth, profileRoutes);
app.use('/api/user/evidence', restrictedCors, userAuth, evidenceRoutes);

// ---------------------------------------------------------------------
// ADMIN ZONE — /api/admin/*
// ---------------------------------------------------------------------
app.use('/api/admin/auth', restrictedCors, adminAuthRoutes);
app.use('/api/admin/companies', restrictedCors, adminAuth, adminCompaniesRoutes);
app.use('/api/admin/dashboard', restrictedCors, adminAuth, adminDashboardRoutes);
app.use('/api/admin/dpo-chat', restrictedCors, adminAuth, adminDpoChatRoutes);
app.use('/api/admin/billing', restrictedCors, adminAuth, adminBillingRoutes);
app.use('/api/admin/tickets', restrictedCors, adminAuth, adminTicketRoutes);
app.use('/api/admin/audit-logs', restrictedCors, adminAuth, adminAuditLogRoutes);
app.use('/api/admin/evidence', restrictedCors, adminAuth, adminEvidenceRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Error handler — hamesha sabse aakhri mein
app.use(errorHandler);

module.exports = app;
