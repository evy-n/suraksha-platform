// =====================================================================
// USER AUTH MIDDLEWARE
// Yeh sirf USER PORTAL ke routes ko protect karta hai. Isko ADMIN
// routes pe kabhi use nahi karna — admin ka apna alag middleware hai
// (adminAuth.js), jo alag secret use karta hai.
// =====================================================================
const { verifyUserToken } = require('../utils/jwt');

function userAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided. Please log in.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = verifyUserToken(token);
    // req.user ab is request ke aage saare controllers mein available hoga
    req.user = decoded; // { userId, companyId, role }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

module.exports = userAuth;
