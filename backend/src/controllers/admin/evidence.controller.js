// =====================================================================
// ADMIN EVIDENCE REVIEW CONTROLLER
// SUPPORT/DPO/SUPER_ADMIN review evidence a company has submitted.
// Reviewing is restricted the same way DPO chat is (see
// routes/admin/evidence.routes.js) — evidence can contain sensitive
// compliance material, so SALES has no route to it.
// =====================================================================
const prisma = require('../../config/db');

// POST /api/admin/evidence/:evidenceId/review
// Body: { decision: "APPROVED" | "REJECTED" | "NEEDS_CHANGES", notes? }
async function reviewEvidence(req, res, next) {
  try {
    const { evidenceId } = req.params;
    const { decision, notes } = req.body;
    if (!['APPROVED', 'REJECTED', 'NEEDS_CHANGES'].includes(decision)) {
      return res.status(400).json({ error: 'decision must be APPROVED, REJECTED, or NEEDS_CHANGES.' });
    }

    const evidence = await prisma.evidence.findUnique({ where: { id: evidenceId } });
    if (!evidence) return res.status(404).json({ error: 'Evidence not found.' });

    const newStatus = decision === 'APPROVED' ? 'APPROVED' : decision === 'REJECTED' ? 'REJECTED' : 'SUBMITTED';

    const [review] = await prisma.$transaction([
      prisma.review.create({
        data: { evidenceId, reviewerId: req.admin.adminId, reviewerType: 'ADMIN', decision, notes: notes || null },
      }),
      prisma.evidence.update({ where: { id: evidenceId }, data: { status: newStatus } }),
    ]);

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
}

module.exports = { reviewEvidence };
