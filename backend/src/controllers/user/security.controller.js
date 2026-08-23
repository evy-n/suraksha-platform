// =====================================================================
// SECURITY SCAN CONTROLLER
// "Security Scan Results" screen — real scan chalata hai (securityScanner.js
// se), result database mein save karta hai, aur agar company ne pehli
// baar scan chalaya hai, related checklist item ko auto-COMPLETE kar
// deta hai (checklist aur scanner ko genuinely jodta hai, sirf decorative
// nahi).
//
// Is version mein monitoring settings bhi hain — company apna
// "monitoredUrl" set karke automatic scheduler (jobs/scheduler.js) ke
// liye eligible ban sakti hai.
// =====================================================================
const prisma = require('../../config/db');
const { runSecurityScan } = require('../../utils/securityScanner');
const { checkCompanyBreaches } = require('../../utils/breachMonitor');

// POST /api/user/security/scan — Body: { url }
// Yeh call synchronous hai aur real network requests karta hai, isliye
// 5-15 second tak lag sakta hai — frontend ko loading state dikhani zaroori hai.
async function runScan(req, res, next) {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ error: 'A website URL is required to scan.' });
    }

    const result = await runSecurityScan(url);

    const scan = await prisma.securityScan.create({
      data: {
        companyId: req.user.companyId,
        riskScore: result.riskScore,
        findingsJson: JSON.stringify(result.findings),
        scannedUrl: result.scannedUrl,
        triggeredBy: 'MANUAL',
      },
    });

    // Checklist ke saath real integration: agar "Run your first website
    // vulnerability scan" item abhi tak PENDING hai, use COMPLETED kar do
    const scanChecklistItem = await prisma.complianceItem.findFirst({
      where: {
        companyId: req.user.companyId,
        title: { contains: 'vulnerability scan' },
        status: 'PENDING',
      },
    });
    if (scanChecklistItem) {
      await prisma.complianceItem.update({
        where: { id: scanChecklistItem.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    }

    res.status(201).json({
      scan: { id: scan.id, riskScore: scan.riskScore, scanDate: scan.scanDate },
      findings: result.findings,
      scannedUrl: result.scannedUrl,
      pagesScanned: result.pagesScanned,
      emailSecurity: result.emailSecurity,
      coverage: result.coverage,
      checklistAutoCompleted: !!scanChecklistItem,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/security/scans — list of all past scans
async function listScans(req, res, next) {
  try {
    const scans = await prisma.securityScan.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { scanDate: 'desc' },
    });

    // findingsJson ko wapas parse karke bhejo taaki frontend ko JSON.parse
    // khud na karna pade
    const parsed = scans.map((s) => ({
      ...s,
      findings: JSON.parse(s.findingsJson),
    }));

    res.json({ scans: parsed });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/security/monitoring — current auto-monitoring settings
async function getMonitoringSettings(req, res, next) {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { subscription: true },
    });

    const eligiblePlans = ['GROWTH', 'FULL_MSSP'];
    const isEligible = eligiblePlans.includes(company?.subscription?.planType);

    res.json({
      monitoredUrl: company.monitoredUrl,
      autoMonitoringEnabled: company.autoMonitoringEnabled,
      isEligible, // Starter plan wale is feature ke liye eligible nahi hain
      currentPlan: company?.subscription?.planType || 'STARTER',
    });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/security/monitoring — Body: { monitoredUrl, autoMonitoringEnabled }
async function updateMonitoringSettings(req, res, next) {
  try {
    const { monitoredUrl, autoMonitoringEnabled } = req.body;

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { subscription: true },
    });

    const eligiblePlans = ['GROWTH', 'FULL_MSSP'];
    if (autoMonitoringEnabled && !eligiblePlans.includes(company?.subscription?.planType)) {
      return res.status(403).json({ error: 'Automatic 24/7 monitoring is only available on Growth and Full MSSP plans. Please upgrade your plan.' });
    }

    const updated = await prisma.company.update({
      where: { id: req.user.companyId },
      data: {
        ...(monitoredUrl !== undefined && { monitoredUrl }),
        ...(typeof autoMonitoringEnabled === 'boolean' && { autoMonitoringEnabled }),
      },
    });

    res.json({ monitoredUrl: updated.monitoredUrl, autoMonitoringEnabled: updated.autoMonitoringEnabled });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/security/breach-check — company ke team members ke
// emails ko real breach databases ke against check karta hai
async function checkBreaches(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      where: { companyId: req.user.companyId },
      select: { email: true },
    });
    const emails = users.map((u) => u.email);
    const results = await checkCompanyBreaches(emails);
    res.json({ results });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/security/report-frequency — Body: { frequency: "WEEKLY"|"MONTHLY"|"OFF" }
async function updateReportFrequency(req, res, next) {
  try {
    const { frequency } = req.body;
    if (!['WEEKLY', 'MONTHLY', 'OFF'].includes(frequency)) {
      return res.status(400).json({ error: 'Invalid frequency.' });
    }
    const company = await prisma.company.update({
      where: { id: req.user.companyId },
      data: { reportFrequency: frequency },
    });
    res.json({ reportFrequency: company.reportFrequency });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  runScan, listScans, getMonitoringSettings, updateMonitoringSettings,
  checkBreaches, updateReportFrequency,
};
