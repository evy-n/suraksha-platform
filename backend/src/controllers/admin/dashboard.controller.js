// =====================================================================
// ADMIN DASHBOARD CONTROLLER
// "Admin Dashboard" screen — total customers, plan breakdown, average
// compliance score across all clients, pending data-rights requests etc.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/admin/dashboard/metrics
async function getMetrics(req, res, next) {
  try {
    const totalCompanies = await prisma.company.count();

    const subscriptions = await prisma.subscription.findMany();
    const planBreakdown = subscriptions.reduce((acc, sub) => {
      acc[sub.planType] = (acc[sub.planType] || 0) + 1;
      return acc;
    }, {});

    const allChecklistItems = await prisma.complianceItem.findMany();
    const totalItems = allChecklistItems.length;
    const completedItems = allChecklistItems.filter((i) => i.status === 'COMPLETED').length;
    const avgComplianceScore = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);

    const pendingDataRequests = await prisma.dataRightsRequest.count({ where: { status: 'PENDING' } });
    const openBreaches = await prisma.breachReport.count({ where: { status: 'OPEN' } });

    res.json({
      totalCompanies,
      planBreakdown,
      avgComplianceScore,
      pendingDataRequests,
      openBreaches,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMetrics };
