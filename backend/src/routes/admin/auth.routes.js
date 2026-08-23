// =====================================================================
// ADMIN AUTH ROUTES — Base path: /api/admin/auth
// Note: koi "/signup" route nahi hai — admins seed script se banaye
// jaate hain (dekho prisma/seed.js), signup form public nahi hai.
// =====================================================================
const express = require('express');
const router = express.Router();
const { login, me } = require('../../controllers/admin/auth.controller');
const { adminAuth } = require('../../middleware/adminAuth');
const { rateLimit, fieldKey } = require('../../middleware/rateLimit');

// Admin accounts are a high-value target (full internal access) — kept
// tighter than the user-portal limits above.
const adminLoginPerAccount = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyFn: fieldKey('email'), message: 'Too many login attempts for this admin account. Please try again later.' });
const adminLoginPerIp = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login attempts from this network. Please try again later.' });

router.post('/login', adminLoginPerIp, adminLoginPerAccount, login);      // POST /api/admin/auth/login
router.get('/me', adminAuth, me);  // GET  /api/admin/auth/me (protected)

module.exports = router;
