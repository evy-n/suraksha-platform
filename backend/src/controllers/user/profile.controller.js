// =====================================================================
// PROFILE CONTROLLER
// "Profile" screen (Account section) — user apni khud ki details
// (naam, phone) dekh/edit kar sakta hai. Email edit nahi hota (login
// identity se juda hai), role bhi edit nahi hota (sirf Owner control karta hai).
// =====================================================================
const prisma = require('../../config/db');

// GET /api/user/profile
async function getProfile(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ profile: user });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/profile — Body: { name?, phone? }
async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    const user = await prisma.user.update({
      where: { id: req.user.userId },
      data: {
        ...(name && { name }),
        ...(phone !== undefined && { phone }),
      },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    });
    res.json({ profile: user });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProfile, updateProfile };
