// =====================================================================
// JWT UTILITIES
// Yeh file dikhata hai ki User login aur Admin login KAISE alag rehte
// hain: dono ke liye alag SECRET KEY use hoti hai (.env se).
// Matlab agar kisi tarah User ka token leak bhi ho jaye, woh Admin
// panel mein kaam nahi karega — kyunki secret hi alag hai.
// =====================================================================
const jwt = require('jsonwebtoken');

const USER_SECRET = process.env.USER_JWT_SECRET;
const ADMIN_SECRET = process.env.ADMIN_JWT_SECRET;
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function signUserToken(payload) {
  // payload = { userId, companyId, role }
  return jwt.sign(payload, USER_SECRET, { expiresIn: EXPIRES_IN, audience: 'user-portal', algorithm: 'HS256' });
}

function verifyUserToken(token) {
  // `algorithms` is pinned so a token signed/forged with a different
  // algorithm (e.g. "none", or RS256 with a public value substituted as
  // the HMAC secret — classic algorithm-confusion attacks) is rejected
  // outright, rather than trusting whatever `alg` header the token
  // itself claims.
  return jwt.verify(token, USER_SECRET, { audience: 'user-portal', algorithms: ['HS256'] });
}

function signAdminToken(payload) {
  // payload = { adminId, role }
  return jwt.sign(payload, ADMIN_SECRET, { expiresIn: EXPIRES_IN, audience: 'admin-portal', algorithm: 'HS256' });
}

function verifyAdminToken(token) {
  return jwt.verify(token, ADMIN_SECRET, { audience: 'admin-portal', algorithms: ['HS256'] });
}

module.exports = {
  signUserToken,
  verifyUserToken,
  signAdminToken,
  verifyAdminToken,
};
