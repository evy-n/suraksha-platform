// =====================================================================
// USER AUTH ROUTES
// Base path (app.js mein mount hota hai): /api/user/auth
// =====================================================================
const express = require('express');
const router = express.Router();
const { supabaseSync, signup, login, me } = require('../../controllers/user/auth.controller');
const userAuth = require('../../middleware/userAuth');
const { rateLimit, fieldKey } = require('../../middleware/rateLimit');

// Brute-force / credential-stuffing protection: keyed by email so an
// attacker rotating IPs against one account is still caught, plus a
// looser per-IP cap so one IP can't hammer many accounts either.
const loginPerAccount = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, keyFn: fieldKey('email'), message: 'Too many login attempts for this account. Please try again in a few minutes.' });
const loginPerIp = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Too many login attempts from this network. Please try again in a few minutes.' });
const signupLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'Too many signup attempts. Please try again later.' });
const supabaseSyncLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Too many attempts. Please try again later.' });

router.post('/supabase-sync', supabaseSyncLimiter, supabaseSync); // POST /api/user/auth/supabase-sync (Google/Phone/Email via Supabase)
router.post('/signup', signupLimiter, signup);              // POST /api/user/auth/signup (legacy email+password)
router.post('/login', loginPerIp, loginPerAccount, login);  // POST /api/user/auth/login (legacy email+password)
router.get('/me', userAuth, me);             // GET  /api/user/auth/me (protected, uses OUR app JWT)

module.exports = router;
