// =====================================================================
// ADMIN AUTH CONTROLLER
// Notice: yeh "Admin" table use karta hai (User table nahi), aur
// signAdminToken() use karta hai (jo ADMIN_JWT_SECRET se sign hota hai).
// Matlab yeh literally ek alag login system hai, User se sirf pattern
// mein similar hai, par data aur security dono alag hain.
//
// Admin accounts sign-up se nahi banti (koi bhi "admin bana lo" nahi
// kar sakta) — inhe seed script se ya Super Admin khud manually create
// karta hai. Yeh security best-practice hai.
// =====================================================================
const bcrypt = require('bcryptjs');
const prisma = require('../../config/db');
const { signAdminToken } = require('../../utils/jwt');
const { logAudit } = require('../../utils/auditLog');
const { checkLockout, recordFailedAttempt, clearLockout } = require('../../utils/accountLockout');

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Admin accounts are a higher-value target than user accounts (full
    // internal access) — same persistent-lockout mechanism, separate
    // "admin" scope so a lockout on one portal never affects the other.
    const lockout = await checkLockout('admin', email);
    if (lockout.locked) {
      res.setHeader('Retry-After', String(lockout.retryAfterSeconds));
      return res.status(429).json({ error: `Too many failed login attempts. Try again in ${lockout.retryAfterSeconds} seconds.` });
    }

    const admin = await prisma.admin.findUnique({ where: { email } });
    if (!admin) {
      await recordFailedAttempt('admin', email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isValid = await bcrypt.compare(password, admin.passwordHash);
    if (!isValid) {
      await recordFailedAttempt('admin', email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await clearLockout('admin', email);

    const token = signAdminToken({ adminId: admin.id, role: admin.role });

    logAudit({
      actorType: 'ADMIN',
      actorId: admin.id,
      actorName: admin.name,
      action: 'ADMIN_LOGIN',
    });

    res.json({
      message: 'Admin login successful.',
      token,
      admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/auth/me
async function me(req, res, next) {
  try {
    const admin = await prisma.admin.findUnique({ where: { id: req.admin.adminId } });
    if (!admin) return res.status(404).json({ error: 'Admin not found.' });

    res.json({ admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, me };
