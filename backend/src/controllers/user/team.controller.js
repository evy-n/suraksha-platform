// =====================================================================
// TEAM MANAGEMENT CONTROLLER
// "Team Management" screen — sirf OWNER role wale staff invite/remove
// kar sakte hain. Naya staff member ek temporary password ke saath
// banaya jata hai, aur unhe email se credentials bheje jaate hain
// (real notifications.js integration reuse — decorative nahi).
// =====================================================================
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const prisma = require('../../config/db');
const { sendEmail } = require('../../utils/notifications');
const { logAudit } = require('../../utils/auditLog');

function generateTempPassword() {
  // Ek readable-ish random password, jaise "Sr7kQmZp2A"
  return crypto.randomBytes(6).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
}

// GET /api/user/team — poori team list (owner + staff)
async function listTeam(req, res, next) {
  try {
    const team = await prisma.user.findMany({
      where: { companyId: req.user.companyId },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ team });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/team/invite — Body: { name, email } — SIRF OWNER kar sakta hai
async function inviteStaff(req, res, next) {
  try {
    if (req.user.role !== 'OWNER') {
      return res.status(403).json({ error: 'Only the account owner can invite team members.' });
    }

    const { name, email } = req.body;
    if (!name || !email) {
      return res.status(400).json({ error: 'name and email are required.' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const staffUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: 'STAFF',
        companyId: req.user.companyId,
      },
    });

    const company = await prisma.company.findUnique({ where: { id: req.user.companyId } });

    // Credentials email karo — real notification, fire-and-forget
    sendEmail(
      email,
      `You've been invited to ${company?.name || 'SuRaksha'}`,
      `<h2>Welcome, ${name}!</h2>
       <p>You've been added as a team member on SuRaksha for <b>${company?.name}</b>.</p>
       <p><b>Login email:</b> ${email}<br/><b>Temporary password:</b> ${tempPassword}</p>
       <p>Please log in and consider this a temporary password shared securely (change your password after first login in a production setup).</p>`
    ).catch(() => {});

    res.status(201).json({
      message: 'Team member invited. Login credentials have been emailed.',
      user: { id: staffUser.id, name: staffUser.name, email: staffUser.email, role: staffUser.role },
      // Dev-convenience only: temp password is returned in the response
      // so that if email isn't configured locally, you can still see it
      // without digging through the DB. This is now hard-gated to
      // non-production — returning a live account's password in an API
      // response in production would let anyone who can read that
      // response (logs, proxies, browser history) take over the new
      // account before the invited person ever logs in.
      ...(process.env.NODE_ENV !== 'production' ? { devOnlyTempPassword: tempPassword } : {}),
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/user/team/:userId — SIRF OWNER kar sakta hai, khud ko remove nahi kar sakta
async function removeStaff(req, res, next) {
  try {
    if (req.user.role !== 'OWNER') {
      return res.status(403).json({ error: 'Only the account owner can remove team members.' });
    }

    const { userId } = req.params;

    if (userId === req.user.userId) {
      return res.status(400).json({ error: 'You cannot remove yourself.' });
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target || target.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Team member not found.' });
    }
    if (target.role === 'OWNER') {
      return res.status(400).json({ error: 'Cannot remove the account owner.' });
    }

    await prisma.user.delete({ where: { id: userId } });

    logAudit({
      actorType: 'USER',
      actorId: req.user.userId,
      actorName: 'Owner',
      action: 'STAFF_REMOVED',
      targetType: 'User',
      targetId: userId,
      metadata: { removedEmail: target.email, companyId: req.user.companyId },
    });

    res.json({ message: 'Team member removed.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listTeam, inviteStaff, removeStaff };
