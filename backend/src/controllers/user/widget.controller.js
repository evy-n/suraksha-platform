// =====================================================================
// CONSENT WIDGET CONTROLLER
// "Consent Widget Builder" screen — company apna banner customize karta
// hai (text/color/categories), hume ek unique widgetCode milta hai jo
// woh apni website ke <head> mein ek <script> tag ke through paste
// karega.
//
// Is file mein ab 5 cheezein hain:
//   1. generateWidget / listWidgets  → company apna widget banata hai
//      (aur uska pehla immutable WidgetVersion bhi)
//   2. updateWidget                  → banner/theme/categories edit —
//      HAR CONTENT CHANGE ek NAYA immutable WidgetVersion row banata
//      hai aur policyVersion bump karta hai (see below for why this is
//      always-on, not optional)
//   3. getPublicWidgetConfig         → widget.js yeh call karta hai config lene ke liye
//   4. logConsent                    → widget.js yeh call karta hai jab visitor Accept/Reject/Withdraw kare
//   5. getConsentLogs                → company apne dashboard mein consent history dekh sake
//
// IMMUTABLE WIDGET VERSIONING (Phase 6): previously, ConsentLog only
// stored a client-submitted `noticeTextSnapshot` string — useful as
// supplemental telemetry, but not authoritative, since an anonymous
// browser client's own claim about what it saw isn't independently
// verifiable. WidgetVersion is the server-side, tenant-owned,
// never-edited-in-place source of truth: every content change creates
// a new version row; ConsentLog.widgetVersionId is derived and set by
// the SERVER (never trusted from the client) by looking up the
// version matching the visitor's validated policyVersion.
// =====================================================================
const crypto = require('crypto');
const prisma = require('../../config/db');

const BACKEND_PUBLIC_URL = process.env.BACKEND_PUBLIC_URL || 'http://localhost:4000';

// Configurable, not hardcoded into logic anywhere else — a company can
// pass its own `categories` array at generate/update time. This is
// just the default for a brand-new widget when none is specified.
const DEFAULT_CATEGORIES = ['NECESSARY', 'FUNCTIONAL', 'ANALYTICS', 'MARKETING'];

function computeContentHash(bannerText, themeColor, categories) {
  return crypto.createHash('sha256').update(`${bannerText}|${themeColor}|${JSON.stringify(categories)}`).digest('hex');
}

// POST /api/user/widget/generate
// Body: { bannerText?, themeColor?, categories? }
async function generateWidget(req, res, next) {
  try {
    const { bannerText, themeColor, categories } = req.body;
    const widgetCode = crypto.randomBytes(8).toString('hex'); // e.g. "a1b2c3d4e5f6..."
    const finalBannerText = bannerText || 'We use cookies and collect data as per our Privacy Policy.';
    const finalThemeColor = themeColor || '#1F2937';
    const finalCategories = Array.isArray(categories) && categories.length ? categories : DEFAULT_CATEGORIES;

    const widget = await prisma.consentWidget.create({
      data: {
        companyId: req.user.companyId,
        widgetCode,
        bannerText: finalBannerText,
        themeColor: finalThemeColor,
        policyVersion: 1,
      },
    });

    await prisma.widgetVersion.create({
      data: {
        widgetId: widget.id,
        version: 1,
        bannerText: finalBannerText,
        themeColor: finalThemeColor,
        categoriesJson: JSON.stringify(finalCategories),
        contentHash: computeContentHash(finalBannerText, finalThemeColor, finalCategories),
        createdByUserId: req.user.userId,
      },
    });

    // Yeh woh ACTUAL, REAL <script> snippet hai jo company apni website
    // ke <head> mein paste karegi. widget.js file backend/public/widget.js
    // mein hai aur backend hi usko static-serve karta hai (dekho app.js).
    // Production mein BACKEND_PUBLIC_URL ko apne real domain se replace karna.
    const embedSnippet = `<script src="${BACKEND_PUBLIC_URL}/widget.js" data-widget-id="${widget.widgetCode}"></script>`;

    res.status(201).json({ widget, embedSnippet });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/widget — company ke saare widgets list karna
async function listWidgets(req, res, next) {
  try {
    const widgets = await prisma.consentWidget.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ widgets });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/widget/:widgetId
// Body: { bannerText?, themeColor?, categories? }
// Any actual content change here ALWAYS creates a new immutable
// WidgetVersion and bumps policyVersion — there is deliberately no
// "skip versioning for this edit" option anymore. An earlier version
// of this endpoint had an optional `bumpPolicyVersion` flag, which
// meant a company COULD edit the live banner text without ever
// creating a new version — leaving the "authoritative" version row
// silently out of sync with what visitors were actually being shown.
// Always-version-on-change removes that foot-gun; a no-op request
// (fields identical to current state) does NOT create a redundant
// version.
async function updateWidget(req, res, next) {
  try {
    const { widgetId } = req.params;
    const { bannerText, themeColor, categories } = req.body;

    const existing = await prisma.consentWidget.findUnique({ where: { id: widgetId } });
    if (!existing || existing.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Widget not found.' });
    }

    const latestVersion = await prisma.widgetVersion.findFirst({ where: { widgetId }, orderBy: { version: 'desc' } });

    const newBannerText = bannerText !== undefined ? bannerText : existing.bannerText;
    const newThemeColor = themeColor !== undefined ? themeColor : existing.themeColor;
    const newCategories = Array.isArray(categories) ? categories : (latestVersion ? JSON.parse(latestVersion.categoriesJson) : DEFAULT_CATEGORIES);
    const newCategoriesJson = JSON.stringify(newCategories);

    const changed = newBannerText !== existing.bannerText
      || newThemeColor !== existing.themeColor
      || (latestVersion ? newCategoriesJson !== latestVersion.categoriesJson : true);

    if (!changed) {
      return res.json({ message: 'No changes to apply.', widget: existing });
    }

    const nextVersionNumber = (latestVersion?.version || 0) + 1;
    const contentHash = computeContentHash(newBannerText, newThemeColor, newCategories);

    const [widget] = await prisma.$transaction([
      prisma.consentWidget.update({
        where: { id: widgetId },
        data: { bannerText: newBannerText, themeColor: newThemeColor, policyVersion: nextVersionNumber },
      }),
      prisma.widgetVersion.create({
        data: {
          widgetId,
          version: nextVersionNumber,
          bannerText: newBannerText,
          themeColor: newThemeColor,
          categoriesJson: newCategoriesJson,
          contentHash,
          createdByUserId: req.user.userId,
        },
      }),
    ]);

    res.json({ message: 'Widget updated — a new immutable version was recorded, and returning visitors will be re-prompted.', widget });
  } catch (err) {
    next(err);
  }
}

// PUBLIC endpoint (no auth) — widget.js ye call karta hai end-customer ki
// website pe consent config load karne ke liye
// GET /api/public/widget/:widgetCode
async function getPublicWidgetConfig(req, res, next) {
  try {
    const widget = await prisma.consentWidget.findUnique({
      where: { widgetCode: req.params.widgetCode },
    });
    if (!widget) return res.status(404).json({ error: 'Widget not found.' });

    const latestVersion = await prisma.widgetVersion.findFirst({ where: { widgetId: widget.id }, orderBy: { version: 'desc' } });

    res.json({
      widgetId: widget.id,
      bannerText: widget.bannerText,
      themeColor: widget.themeColor,
      policyVersion: widget.policyVersion,
      categories: latestVersion ? JSON.parse(latestVersion.categoriesJson) : DEFAULT_CATEGORIES,
    });
  } catch (err) {
    next(err);
  }
}

// PUBLIC endpoint (no auth) — widget.js ye call karta hai jab end-customer
// (visitor) "Accept" ya "Reject" click kare, ya baad mein consent
// WITHDRAW kare. Yeh consent EVIDENCE record karta hai (not the same
// thing as "automatically legally valid consent" — see the schema
// comment on ConsentLog for why that distinction matters).
// POST /api/public/widget/:widgetCode/consent
// Body: { visitorId, action: "ACCEPT" | "REJECT" | "WITHDRAW", pageUrl,
//         policyVersion?, noticeTextSnapshot?,
//         decisions?: { [category]: boolean } }
async function logConsent(req, res, next) {
  try {
    const { visitorId, action, pageUrl, policyVersion: submittedVersion, noticeTextSnapshot: submittedNotice, decisions } = req.body;

    if (!visitorId || !['ACCEPT', 'REJECT', 'WITHDRAW'].includes(action)) {
      return res.status(400).json({ error: 'visitorId and a valid action (ACCEPT/REJECT/WITHDRAW) are required.' });
    }

    const widget = await prisma.consentWidget.findUnique({
      where: { widgetCode: req.params.widgetCode },
    });
    if (!widget) return res.status(404).json({ error: 'Widget not found.' });

    // Prefer what the CLIENT captured at click-time over re-reading the
    // widget's current live config, but validate it: a submitted
    // version must be a positive integer no greater than the widget's
    // current version. Falls back to the widget's live policyVersion
    // if the client didn't send anything (older cached widget.js).
    const versionIsValid = Number.isInteger(submittedVersion) && submittedVersion > 0 && submittedVersion <= widget.policyVersion;
    const policyVersion = versionIsValid ? submittedVersion : widget.policyVersion;

    // AUTHORITATIVE server-side link (Phase 6): derive the real
    // WidgetVersion row from the (validated) policyVersion number
    // ourselves — never trust a client-submitted widgetVersionId
    // directly, since an anonymous browser client's claim to reference
    // a specific internal row isn't independently verifiable.
    const widgetVersion = await prisma.widgetVersion.findUnique({
      where: { widgetId_version: { widgetId: widget.id, version: policyVersion } },
    });

    // Client-submitted snapshot remains as SUPPLEMENTAL telemetry only
    // — widgetVersion.bannerText above is authoritative when present.
    const noticeTextSnapshot = (typeof submittedNotice === 'string' && submittedNotice.trim())
      ? submittedNotice.slice(0, 2000) // cap length — this is a snapshot for evidence, not free-form storage
      : (widgetVersion?.bannerText || widget.bannerText);

    const log = await prisma.consentLog.create({
      data: {
        widgetId: widget.id,
        companyId: widget.companyId,
        visitorId,
        action,
        policyVersion,
        widgetVersionId: widgetVersion?.id || null,
        noticeTextSnapshot,
        pageUrl: pageUrl || null,
      },
    });

    // Granular per-category decisions (Phase 7) — optional. A plain
    // Accept-all/Reject-all/Withdraw-all doesn't need this; when a
    // visitor makes custom per-category choices, they're recorded here
    // — validated against the categories THIS widget version actually
    // offered (can't grant/deny a category that was never presented).
    if (decisions && typeof decisions === 'object' && widgetVersion) {
      const allowedCategories = JSON.parse(widgetVersion.categoriesJson);
      const decisionRows = Object.entries(decisions)
        .filter(([category, granted]) => allowedCategories.includes(category) && typeof granted === 'boolean')
        .map(([category, granted]) => ({ consentLogId: log.id, category, granted }));
      if (decisionRows.length) {
        await prisma.consentDecision.createMany({ data: decisionRows });
      }
    }

    res.status(201).json({ message: 'Consent recorded.', logId: log.id, policyVersion });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/widget/:widgetId/logs — company apne dashboard se consent
// history dekh sakti hai (kitne log Accept/Reject kar rahe hain)
async function getConsentLogs(req, res, next) {
  try {
    const { widgetId } = req.params;

    // Security check: yeh widget isi company ka hona chahiye
    const widget = await prisma.consentWidget.findUnique({ where: { id: widgetId } });
    if (!widget || widget.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Widget not found.' });
    }

    const logs = await prisma.consentLog.findMany({
      where: { widgetId },
      orderBy: { createdAt: 'desc' },
      take: 100, // recent 100 hi bhejo, poori history nahi (performance)
      include: { decisions: true },
    });

    const totalAccept = logs.filter((l) => l.action === 'ACCEPT').length;
    const totalReject = logs.filter((l) => l.action === 'REJECT').length;
    const totalWithdraw = logs.filter((l) => l.action === 'WITHDRAW').length;

    res.json({ logs, summary: { totalAccept, totalReject, totalWithdraw, total: logs.length } });
  } catch (err) {
    next(err);
  }
}

module.exports = { generateWidget, listWidgets, updateWidget, getPublicWidgetConfig, logConsent, getConsentLogs };
