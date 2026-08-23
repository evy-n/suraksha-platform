// =====================================================================
// ADMIN COMPANIES CONTROLLER
// "Customer List/Management" + "Customer Detail View" screens.
// Yeh Admin ko har MSME client ka poora data dikhata hai — jo khud
// User Portal se dikhta hai, wahi backend data hai, bas access Admin
// credentials se ho raha hai (alag token, alag permission level).
// =====================================================================
const prisma = require('../../config/db');

// GET /api/admin/companies
async function listCompanies(req, res, next) {
  try {
    const companies = await prisma.company.findMany({
      include: {
        subscription: true,
        _count: { select: { users: true, checklist: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ companies });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/companies/:id
async function getCompanyDetail(req, res, next) {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
        subscription: true,
        checklist: true,
        documents: true,
        dataRequests: true,
        breaches: true,
      },
    });
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const total = company.checklist.length;
    const completed = company.checklist.filter((i) => i.status === 'COMPLETED').length;
    const scorePercent = total === 0 ? 0 : Math.round((completed / total) * 100);

    res.json({ company, scorePercent });
  } catch (err) {
    next(err);
  }
}

module.exports = { listCompanies, getCompanyDetail };
