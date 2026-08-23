// =====================================================================
// AUTOMATED SECURITY SCAN SCHEDULER — v2
// Yeh woh piece hai jo "24/7 Monitoring" wale pricing-promise ko sach
// banata hai. Bina kisi insaan ke click kiye, yeh:
//
//   1. Har SCAN_SCHEDULE_INTERVAL_HOURS mein khud scan chalata hai
//   2. Naye score ko purane se compare karta hai
//   3. Agar score gira, ya HTTPS/SSL fail hua, turant email/WhatsApp
//      alert bhejta hai, AUR ab WebSocket se LIVE push bhi karta hai
//      (agar user ka browser khula hai, bina refresh kiye turant
//      dikhega — pehle sirf email/scheduled tha, ab genuinely "live" hai)
//   4. Ek alag job — weekly/monthly email summary reports bhejta hai
//
// Yeh server.js se start hota hai jab backend boot hota hai.
// =====================================================================
const prisma = require('../config/db');
const { runSecurityScan } = require('../utils/securityScanner');
const { notifyUser, sendEmail } = require('../utils/notifications');
const { withDistributedLock } = require('../utils/distributedLock');

const SCAN_INTERVAL_HOURS = parseFloat(process.env.SCAN_SCHEDULE_INTERVAL_HOURS || '24');
const SCORE_DROP_ALERT_THRESHOLD = parseInt(process.env.SCAN_SCORE_DROP_ALERT_THRESHOLD || '10', 10);
const ELIGIBLE_PLANS = ['GROWTH', 'FULL_MSSP'];
const REPORT_CHECK_INTERVAL_MS = 60 * 60 * 1000; // har ghante check karo koi report due hai kya

// `io` module-level rakha hai taaki scanOneCompany use turant access kar sake
// bina har function signature mein pass kiye
let ioInstance = null;

async function runScheduledScans() {
  console.log(`[Scheduler] Starting scheduled scan run at ${new Date().toISOString()}`);

  const eligibleCompanies = await prisma.company.findMany({
    where: {
      autoMonitoringEnabled: true,
      monitoredUrl: { not: null },
      subscription: { planType: { in: ELIGIBLE_PLANS } },
    },
    include: { subscription: true },
  });

  console.log(`[Scheduler] Found ${eligibleCompanies.length} companies eligible for auto-monitoring.`);

  for (const company of eligibleCompanies) {
    try {
      await scanOneCompany(company);
    } catch (err) {
      console.error(`[Scheduler] Scan failed for company ${company.id} (${company.name}):`, err.message);
    }
  }

  console.log(`[Scheduler] Scheduled scan run complete.`);
}

async function scanOneCompany(company) {
  const previousScan = await prisma.securityScan.findFirst({
    where: { companyId: company.id },
    orderBy: { scanDate: 'desc' },
  });

  const result = await runSecurityScan(company.monitoredUrl);

  const newScan = await prisma.securityScan.create({
    data: {
      companyId: company.id,
      riskScore: result.riskScore,
      findingsJson: JSON.stringify(result.findings),
      scannedUrl: result.scannedUrl,
      triggeredBy: 'SCHEDULED',
    },
  });

  // ---- LIVE PUSH: browser mein turant naya scan result dikhao, bina refresh ----
  // (yeh "scheduled se live" wala upgrade hai — Socket.io se instant update)
  if (ioInstance) {
    ioInstance.to(`company:${company.id}`).emit('scan-complete', {
      scanId: newScan.id,
      riskScore: newScan.riskScore,
      scanDate: newScan.scanDate,
      triggeredBy: 'SCHEDULED',
    });
  }

  const scoreDropped = previousScan && (previousScan.riskScore - newScan.riskScore >= SCORE_DROP_ALERT_THRESHOLD);
  const criticalFailure = result.findings.some(
    (f) => f.status === 'FAIL' && (f.check === 'HTTPS Enforced' || f.check === 'SSL Certificate')
  );

  if (scoreDropped || criticalFailure) {
    const owner = await prisma.user.findFirst({ where: { companyId: company.id, role: 'OWNER' } });
    const reason = criticalFailure
      ? 'A critical issue (HTTPS or SSL) was detected on your website.'
      : `Your security score dropped from ${previousScan.riskScore} to ${newScan.riskScore}.`;

    // Email/WhatsApp (existing)
    if (owner) {
      notifyUser(owner, `⚠️ Automated Security Alert — ${company.name}`, `${reason} Log in to SuRaksha to see the full scan report and fix the issue.`)
        .catch((e) => console.error('[Scheduler] Alert notification failed:', e.message));
    }

    // LIVE WebSocket push (naya) — agar company ka koi user abhi online hai,
    // turant ek alert-banner dikhega, email ka wait nahi karna padega
    if (ioInstance) {
      ioInstance.to(`company:${company.id}`).emit('security-alert', {
        severity: criticalFailure ? 'CRITICAL' : 'WARNING',
        message: reason,
        scanId: newScan.id,
        timestamp: new Date().toISOString(),
      });
    }

    console.log(`[Scheduler] Alert sent for company ${company.id} (${company.name}): ${reason}`);
  } else {
    console.log(`[Scheduler] Company ${company.id} (${company.name}) scanned — score: ${newScan.riskScore}, no alert needed.`);
  }
}

// =====================================================================
// EMAIL REPORT SCHEDULER — weekly/monthly compliance + security summary
// =====================================================================
function isReportDue(company) {
  if (company.reportFrequency === 'OFF') return false;
  if (!company.lastReportSentAt) return true;

  const daysSinceLastReport = (Date.now() - new Date(company.lastReportSentAt).getTime()) / (1000 * 60 * 60 * 24);
  if (company.reportFrequency === 'WEEKLY') return daysSinceLastReport >= 7;
  if (company.reportFrequency === 'MONTHLY') return daysSinceLastReport >= 30;
  return false;
}

async function sendReportForCompany(company) {
  const [checklist, latestScan, owner] = await Promise.all([
    prisma.complianceItem.findMany({ where: { companyId: company.id } }),
    prisma.securityScan.findFirst({ where: { companyId: company.id }, orderBy: { scanDate: 'desc' } }),
    prisma.user.findFirst({ where: { companyId: company.id, role: 'OWNER' } }),
  ]);

  if (!owner) return;

  const total = checklist.length;
  const completed = checklist.filter((i) => i.status === 'COMPLETED').length;
  const compliancePercent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const html = `
    <h2>Your ${company.reportFrequency === 'WEEKLY' ? 'Weekly' : 'Monthly'} SuRaksha Summary</h2>
    <p><b>${company.name}</b></p>
    <ul>
      <li>Compliance Checklist: <b>${compliancePercent}%</b> complete (${completed}/${total} tasks)</li>
      <li>Latest Security Score: <b>${latestScan ? latestScan.riskScore + '/100' : 'No scans run yet'}</b></li>
    </ul>
    <p>Log in to SuRaksha to see the full dashboard and take action on anything pending.</p>
  `;

  await sendEmail(owner.email, `Your ${company.name} Compliance Summary`, html).catch((e) =>
    console.error('[Scheduler] Report email failed:', e.message)
  );

  await prisma.company.update({ where: { id: company.id }, data: { lastReportSentAt: new Date() } });
  console.log(`[Scheduler] Report sent for company ${company.id} (${company.name}).`);
}

async function runEmailReports() {
  console.log('[Scheduler] Checking which companies are due for their summary report...');
  const companies = await prisma.company.findMany({ where: { reportFrequency: { not: 'OFF' } } });
  const due = companies.filter(isReportDue);
  console.log(`[Scheduler] ${due.length} companies due for a report.`);

  for (const company of due) {
    try {
      await sendReportForCompany(company);
    } catch (err) {
      console.error(`[Scheduler] Report failed for company ${company.id}:`, err.message);
    }
  }
}

// =====================================================================
function startScheduler(io) {
  ioInstance = io || null;

  const intervalMs = SCAN_INTERVAL_HOURS * 60 * 60 * 1000;
  console.log(`[Scheduler] Automated scanning enabled — running every ${SCAN_INTERVAL_HOURS} hour(s).`);
  console.log(`[Scheduler] Live WebSocket alerts: ${ioInstance ? 'ENABLED' : 'disabled (no io instance passed)'}`);

  // Each setInterval tick is wrapped in withDistributedLock (Phase 13):
  // in a single-instance deployment this is a no-op overhead (the lock
  // is always free), but in a multi-instance deployment it's what
  // stops every replica from independently running the same scheduled
  // scan/report at the same moment — only whichever instance claims
  // the lock actually executes; the rest see { ran: false } and skip.
  // Lease duration matches each job's own interval, so a crashed
  // instance's stale lock is reclaimable well before the next tick.
  const runScansLocked = () => withDistributedLock('security-scans', intervalMs, runScheduledScans)
    .catch((e) => console.error('[Scheduler] Scheduled run failed:', e.message));
  const runReportsLocked = () => withDistributedLock('email-reports', REPORT_CHECK_INTERVAL_MS, runEmailReports)
    .catch((e) => console.error('[Scheduler] Report run failed:', e.message));

  runScansLocked();
  setInterval(runScansLocked, intervalMs);

  // Email reports — har ghante check karta hai koi due hai kya (khud report
  // sirf weekly/monthly jaata hai, yeh check frequent hai taaki miss na ho)
  runReportsLocked();
  setInterval(runReportsLocked, REPORT_CHECK_INTERVAL_MS);
}

module.exports = { startScheduler, runScheduledScans, runEmailReports };
