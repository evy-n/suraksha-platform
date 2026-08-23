// =====================================================================
// COMPANY CONTROLLER
// "Profile/Company Settings" screen — company apni details dekh/edit
// kar sakti hai.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/user/company
async function getCompany(req, res, next) {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: { subscription: true },
    });
    if (!company) return res.status(404).json({ error: 'Company not found.' });
    res.json({ company });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/company
async function updateCompany(req, res, next) {
  try {
    const { name, gstin, size } = req.body;

    const company = await prisma.company.update({
      where: { id: req.user.companyId },
      data: {
        ...(name && { name }),
        ...(gstin && { gstin }),
        ...(size && { size }),
      },
    });

    res.json({ company });
  } catch (err) {
    next(err);
  }
}

module.exports = { getCompany, updateCompany };
