// =====================================================================
// ADMIN AUTH MIDDLEWARE
// Yeh sirf ADMIN PORTAL ke routes ko protect karta hai. Notice: isme
// ADMIN_JWT_SECRET use ho raha hai (userAuth.js mein USER_JWT_SECRET
// use hota hai) — yehi wo cheez hai jo dono login systems ko genuinely
// alag rakhti hai, sirf naam se nahi balki cryptographically bhi.
// =====================================================================
const { verifyAdminToken } = require('../utils/jwt');
const { requireSuperAdmin, requireAdminRole } = require('./roleGuard');

function adminAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No admin token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = verifyAdminToken(token);
    req.admin = decoded; // { adminId, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired admin token.' });
  }
}

module.exports = { adminAuth, requireSuperAdmin, requireAdminRole };
