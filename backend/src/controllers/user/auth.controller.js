// =====================================================================
// USER AUTH CONTROLLER
// Ab teen tareeke se login/signup ho sakta hai:
//   1. supabaseSync  → Google/Phone/Email login Supabase se hota hai,
//                       yeh function Supabase identity ko humare apne
//                       Company/User profile se link (ya create) karta
//                       hai, aur humara APNA app-level JWT issue karta
//                       hai (taaki baaki saare 20+ routes/middleware
//                       bina kisi change ke kaam karte rahein)
//   2. signup/login  → PURANA email+password flow, ab bhi kaam karta
//                       hai (demo account isi se login karta hai) —
//                       backward-compatible rakha hai
// =====================================================================
const bcrypt = require('bcryptjs');
const prisma = require('../../config/db');
const { signUserToken } = require('../../utils/jwt');
const { verifySupabaseToken } = require('../../utils/supabaseAuth');
const { getChecklistForSector } = require('../../utils/complianceTemplates');
const { sendEmail } = require('../../utils/notifications');
const { checkLockout, recordFailedAttempt, clearLockout } = require('../../utils/accountLockout');

// ---------------------------------------------------------------------
// Helper: naya Company + User (checklist + subscription samet) banana —
// signup aur supabaseSync dono isی helper ko reuse karte hain
// ---------------------------------------------------------------------
async function createCompanyAndUser({ name, email, phone, passwordHash, supabaseUserId, companyName, sector, size }) {
  const company = await prisma.company.create({
    data: { name: companyName, sector, size: size || '1-10' },
  });

  const user = await prisma.user.create({
    data: {
      name, email, phone,
      passwordHash: passwordHash || null,
      supabaseUserId: supabaseUserId || null,
      role: 'OWNER',
      companyId: company.id,
    },
  });

  const checklistItems = getChecklistForSector(sector);
  await prisma.complianceItem.createMany({
    data: checklistItems.map((item) => ({ companyId: company.id, title: item.title, category: item.category })),
  });

  await prisma.subscription.create({
    data: { companyId: company.id, planType: 'STARTER', status: 'ACTIVE' },
  });

  sendEmail(
    user.email,
    'Welcome to SuRaksha 🛡️',
    `<h2>Welcome, ${user.name}!</h2><p>Your compliance dashboard for <b>${company.name}</b> is ready. We've already created a starting checklist based on your sector.</p>`
  ).catch(() => {});

  return { user, company };
}

// =====================================================================
// POST /api/user/auth/supabase-sync
// Header: Authorization: Bearer <supabase_access_token>
// Body (sirf tab zaroori jab account bilkul naya ho): { companyName, sector, size }
//
// Flow:
//   1. Supabase token verify karo (Google/Phone/Email se aaya hua)
//   2. Check karo: kya is Supabase identity ka humare paas pehle se
//      profile hai?
//        - Haan → seedha login (apna app JWT issue karo)
//        - Nahi, aur companyName diya hai → naya profile banao
//        - Nahi, aur companyName nahi diya → "isNewUser: true" bhejo,
//          frontend onboarding form dikhayega, phir dobara call hoga
//          companyName ke saath
// =====================================================================
async function supabaseSync(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing Supabase access token.' });
    }
    const supabaseToken = authHeader.split(' ')[1];

    let identity;
    try {
      identity = verifySupabaseToken(supabaseToken);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired Supabase session: ' + err.message });
    }

    const existingUser = await prisma.user.findUnique({
      where: { supabaseUserId: identity.supabaseUserId },
      include: { company: true },
    });

    if (existingUser) {
      const token = signUserToken({ userId: existingUser.id, companyId: existingUser.companyId, role: existingUser.role });
      return res.json({
        isNewUser: false,
        token,
        user: { id: existingUser.id, name: existingUser.name, email: existingUser.email, role: existingUser.role },
        company: existingUser.company,
      });
    }

    // Naya Supabase user hai — kya humare paas already isi email wala
    // account hai (jaise woh pehle password se signup kar chuka tha, ab
    // Google se login kar raha hai)? Agar haan, to accounts ko merge/link
    // kar do isی email ke through.
    if (identity.email) {
      const userByEmail = await prisma.user.findUnique({ where: { email: identity.email }, include: { company: true } });
      if (userByEmail) {
        const linked = await prisma.user.update({
          where: { id: userByEmail.id },
          data: { supabaseUserId: identity.supabaseUserId },
          include: { company: true },
        });
        const token = signUserToken({ userId: linked.id, companyId: linked.companyId, role: linked.role });
        return res.json({
          isNewUser: false,
          token,
          user: { id: linked.id, name: linked.name, email: linked.email, role: linked.role },
          company: linked.company,
        });
      }
    }

    // Bilkul naya user hai
    const { companyName, sector, size, name } = req.body;
    if (!companyName || !sector) {
      // Onboarding data abhi tak nahi mila — frontend ko batao ki
      // company details maango, phir dobara yeh endpoint call karo
      return res.json({ isNewUser: true, needsOnboarding: true });
    }

    const { user, company } = await createCompanyAndUser({
      name: name || identity.email?.split('@')[0] || 'New User',
      email: identity.email || `${identity.supabaseUserId}@phone.suraksha.app`, // phone-only users ke paas email nahi hoti
      phone: identity.phone,
      passwordHash: null,
      supabaseUserId: identity.supabaseUserId,
      companyName, sector, size,
    });

    const token = signUserToken({ userId: user.id, companyId: company.id, role: user.role });
    res.status(201).json({
      isNewUser: true,
      needsOnboarding: false,
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      company: { id: company.id, name: company.name, sector: company.sector },
    });
  } catch (err) {
    next(err);
  }
}

// =====================================================================
// PURANA FLOW (backward-compatible) — email/password signup+login,
// demo account (owner@demotextiles.com) isi se kaam karta hai
// =====================================================================
async function signup(req, res, next) {
  try {
    const { name, email, password, phone, companyName, sector, size } = req.body;

    if (!name || !email || !password || !companyName || !sector) {
      return res.status(400).json({ error: 'Missing required fields.' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { user, company } = await createCompanyAndUser({
      name, email, phone, passwordHash, supabaseUserId: null, companyName, sector, size,
    });

    const token = signUserToken({ userId: user.id, companyId: company.id, role: user.role });

    res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      company: { id: company.id, name: company.name, sector: company.sector },
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Persistent lockout check FIRST — before touching the DB for the
    // user record or running bcrypt.compare (which is intentionally
    // slow) — so a locked-out account gets an immediate, cheap 429
    // rather than paying the full auth cost on every locked attempt.
    const lockout = await checkLockout('user', email);
    if (lockout.locked) {
      res.setHeader('Retry-After', String(lockout.retryAfterSeconds));
      return res.status(429).json({ error: `Too many failed login attempts. Try again in ${lockout.retryAfterSeconds} seconds.` });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await recordFailedAttempt('user', email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.passwordHash) {
      // Yeh account Google/Phone se bana tha, kabhi password set hi nahi hua
      return res.status(401).json({ error: 'This account uses Google or Phone login. Please use that instead.' });
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      await recordFailedAttempt('user', email);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await clearLockout('user', email);

    const token = signUserToken({ userId: user.id, companyId: user.companyId, role: user.role });

    res.json({
      message: 'Login successful.',
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/auth/me — current logged-in user ki details (token se verify karke)
async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      include: { company: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found.' });

    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      company: user.company,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { supabaseSync, signup, login, me };
