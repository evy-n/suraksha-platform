// =====================================================================
// ROLE GUARDS (pure logic — no dependency on jwt.js/jsonwebtoken)
// Split out from adminAuth.js so these can be unit-tested without
// needing the jsonwebtoken package loaded (adminAuth.js's OWN
// `adminAuth` function does need it, to verify tokens — but these two
// guards only inspect `req.admin`, already populated by adminAuth
// earlier in the middleware chain, so they have no reason to depend on
// jsonwebtoken themselves).
// =====================================================================

// Optional extra guard: sirf SUPER_ADMIN role ke liye kuch routes lock karna
function requireSuperAdmin(req, res, next) {
  if (req.admin?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Only Super Admin can perform this action.' });
  }
  next();
}

// Generic role guard: `adminAuth` alone only proves "this is SOME
// authenticated internal team member" — it does not mean every admin
// should see everything. In particular, DPO Chat carries confidential
// customer/privacy conversations and previously had no role check at
// all: a SALES or SUPPORT admin could read or post into any company's
// DPO chat purely by knowing (or guessing) its companyId.
// requireAdminRole() closes that — mount it after adminAuth on any
// route that shouldn't be open to every role.
function requireAdminRole(...allowedRoles) {
  return function (req, res, next) {
    if (!req.admin || !allowedRoles.includes(req.admin.role)) {
      return res.status(403).json({ error: `This action requires one of the following roles: ${allowedRoles.join(', ')}.` });
    }
    next();
  };
}

module.exports = { requireSuperAdmin, requireAdminRole };
