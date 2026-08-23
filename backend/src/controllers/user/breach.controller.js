// =====================================================================
// BREACH REPORT CONTROLLER
// "Breach Response Center" screen — jab security incident hota hai,
// company yahan se report/track karti hai. DPDPA ke under, Data
// Protection Board ko 72 GHANTE ke andar inform karna mandatory hai —
// isliye har report ke saath ek "deadline" bhi calculate karke bhejte hain.
// =====================================================================
const prisma = require('../../config/db');
const { notifyUser } = require('../../utils/notifications');
const { logAudit } = require('../../utils/auditLog');
const { DPDPA } = require('../../config/regulatoryRequirements');

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
// Sourced from config/regulatoryRequirements.js instead of a bare
// magic number here — see that file for citation/review-date/
// disclaimer, and update it (not this line) if the rule changes.
const REPORT_DEADLINE_HOURS = DPDPA.breachNotification.deadlineHours;

function attachDeadlineInfo(report) {
  const deadline = new Date(new Date(report.reportedAt).getTime() + REPORT_DEADLINE_HOURS * 60 * 60 * 1000);
  const now = new Date();
  const hoursRemaining = Math.round((deadline.getTime() - now.getTime()) / (60 * 60 * 1000));

  return {
    ...report,
    reportDeadline: deadline.toISOString(),
    hoursRemainingToReport: report.status === 'OPEN' ? hoursRemaining : null,
    isOverdue: report.status === 'OPEN' && hoursRemaining < 0,
  };
}

// POST /api/user/breach — Body: { description, severity }
async function createReport(req, res, next) {
  try {
    const { description, severity } = req.body;

    if (!description || !SEVERITIES.includes(severity)) {
      return res.status(400).json({ error: `description and a valid severity (${SEVERITIES.join('/')}) are required.` });
    }

    const report = await prisma.breachReport.create({
      data: {
        companyId: req.user.companyId,
        description,
        severity,
      },
    });

    // Yeh ek genuinely urgent situation hai — owner ko turant alert
    // karo (email/WhatsApp, jo bhi unhone enable kiya ho). Fire-and-forget
    // taaki notification fail hone se report-creation block na ho.
    prisma.user
      .findFirst({ where: { companyId: req.user.companyId, role: 'OWNER' } })
      .then((owner) => {
        if (owner) {
          notifyUser(
            owner,
            `🚨 Security Incident Reported (${severity})`,
            `A ${severity} severity incident was just logged: "${description}". You have ${REPORT_DEADLINE_HOURS} hours to report this to the Data Protection Board.`
          ).catch(() => {});
        }
      })
      .catch(() => {});

    res.status(201).json({ report: attachDeadlineInfo(report) });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/breach
async function listReports(req, res, next) {
  try {
    const reports = await prisma.breachReport.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { reportedAt: 'desc' },
    });
    res.json({ reports: reports.map(attachDeadlineInfo) });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/breach/:id
async function getReport(req, res, next) {
  try {
    const report = await prisma.breachReport.findUnique({ where: { id: req.params.id } });
    if (!report || report.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Breach report not found.' });
    }
    res.json({ report: attachDeadlineInfo(report) });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/breach/:id — Body: { status: "REPORTED_TO_BOARD" | "RESOLVED" }
async function updateReport(req, res, next) {
  try {
    const { status } = req.body;
    if (!['OPEN', 'REPORTED_TO_BOARD', 'RESOLVED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }

    const existing = await prisma.breachReport.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Breach report not found.' });
    }

    const updated = await prisma.breachReport.update({
      where: { id: req.params.id },
      data: { status },
    });

    logAudit({
      actorType: 'USER',
      actorId: req.user.userId,
      actorName: 'Company user',
      action: 'BREACH_STATUS_CHANGED',
      targetType: 'BreachReport',
      targetId: req.params.id,
      metadata: { newStatus: status, companyId: req.user.companyId },
    });

    res.json({ report: attachDeadlineInfo(updated) });
  } catch (err) {
    next(err);
  }
}

module.exports = { createReport, listReports, getReport, updateReport };
