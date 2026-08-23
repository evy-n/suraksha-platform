// =====================================================================
// COMPLIANCE CONTROLLER
// Yeh "Compliance Score Dashboard" screen ke peeche ka logic hai.
// Score simple hai: (completed items / total items) * 100
//
// ACCOUNTABILITY (important): checklist ko sirf ek click se toggle nahi
// kiya ja sakta — jab bhi koi item COMPLETE/PENDING mark hota hai,
// hum WHO (completedBy) aur kya justification (note) diya, dono save
// karte hain, PLUS AuditLog mein ek permanent record chhodte hain.
// Isse koi bhi galat/fake tarike se "compliant" hone ka daava nahi kar
// sakta bina record ke — agar baad mein audit ho, trace-back ho sakta hai.
// =====================================================================
const prisma = require('../../config/db');
const { logAudit } = require('../../utils/auditLog');

// GET /api/user/compliance/checklist
async function getChecklist(req, res, next) {
  try {
    const items = await prisma.complianceItem.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/compliance/checklist/:itemId
// Body: { status: "COMPLETED" | "PENDING", note?: string }
// NOTE: dono directions (complete karna AUR uncheck karna) ab explicit
// confirmation maangte hain frontend pe — yeh endpoint khud bhi
// "note" accept karta hai jo evidence/justification ke roop mein save hota hai.
async function updateChecklistItem(req, res, next) {
  try {
    const { itemId } = req.params;
    const { status, note } = req.body;

    if (!['COMPLETED', 'PENDING'].includes(status)) {
      return res.status(400).json({ error: 'Status must be COMPLETED or PENDING.' });
    }

    const item = await prisma.complianceItem.findUnique({ where: { id: itemId } });
    if (!item || item.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Checklist item not found.' });
    }

    const actingUser = await prisma.user.findUnique({ where: { id: req.user.userId } });

    const updated = await prisma.complianceItem.update({
      where: { id: itemId },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? new Date() : null,
        completedBy: status === 'COMPLETED' ? (actingUser?.name || 'Unknown') : null,
        note: status === 'COMPLETED' ? (note || null) : null,
      },
    });

    // Permanent audit trail — chahe koi baad mein item ko dobara uncheck
    // kar de, yeh record hamesha ke liye reh jayega ki KISNE, KAB, KYUN
    // complete mark kiya tha
    logAudit({
      actorType: 'USER',
      actorId: req.user.userId,
      actorName: actingUser?.name || 'Unknown',
      action: status === 'COMPLETED' ? 'CHECKLIST_ITEM_COMPLETED' : 'CHECKLIST_ITEM_REVERTED',
      targetType: 'ComplianceItem',
      targetId: itemId,
      metadata: { title: item.title, note: note || null, companyId: req.user.companyId },
    });

    res.json({ item: updated });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/compliance/score  → Dashboard ke liye summary
async function getScore(req, res, next) {
  try {
    const items = await prisma.complianceItem.findMany({
      where: { companyId: req.user.companyId },
    });

    const total = items.length;
    const completed = items.filter((i) => i.status === 'COMPLETED').length;
    const scorePercent = total === 0 ? 0 : Math.round((completed / total) * 100);

    const byCategory = {};
    for (const item of items) {
      if (!byCategory[item.category]) byCategory[item.category] = { total: 0, completed: 0 };
      byCategory[item.category].total += 1;
      if (item.status === 'COMPLETED') byCategory[item.category].completed += 1;
    }

    res.json({ scorePercent, completed, total, byCategory });
  } catch (err) {
    next(err);
  }
}

module.exports = { getChecklist, updateChecklistItem, getScore };
