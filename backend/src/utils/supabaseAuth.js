// =====================================================================
// SUPABASE AUTH VERIFIER
// Jab frontend Supabase se login karta hai (Google/Phone/Email), Supabase
// ek JWT access_token deta hai. Yeh function us token ko verify karta hai
// — Supabase project ke JWT Secret se (Project Settings → API → JWT Secret
// in Supabase dashboard).
//
// NOTE: Yeh standard/legacy HS256 shared-secret verification hai, jo
// zyadatar Supabase projects mein kaam karta hai. Agar tumhara Supabase
// project asymmetric (RS256/ES256) JWT signing use karta hai (naye
// projects mein default option), tumhe "jwks-rsa" package se JWKS
// endpoint se verify karna padega — Supabase dashboard mein "JWT Signing
// Keys" section check karo yeh dekhne ke liye ki tumhara project kaunsa
// use kar raha hai.
// =====================================================================
const jwt = require('jsonwebtoken');

const SUPABASE_JWT_SECRET = process.env.SUPABASE_JWT_SECRET;

function verifySupabaseToken(token) {
  if (!SUPABASE_JWT_SECRET) {
    throw new Error('SUPABASE_JWT_SECRET is not configured in .env — Supabase login cannot be verified.');
  }
  // Supabase JWTs mein audience "authenticated" hoti hai.
  // `algorithms` pinned to HS256 (the legacy shared-secret scheme this
  // function verifies) so a token can't be replayed with a different
  // `alg` header to bypass the signature check (algorithm-confusion).
  // If the Supabase project uses asymmetric (RS256/ES256) signing keys
  // instead, this function's docstring above already flags that a
  // JWKS-based verifier is needed — that verifier should equally pin
  // its own expected algorithm(s), never accept whatever `alg` the
  // token itself claims.
  const decoded = jwt.verify(token, SUPABASE_JWT_SECRET, { audience: 'authenticated', algorithms: ['HS256'] });
  return {
    supabaseUserId: decoded.sub,
    email: decoded.email || null,
    phone: decoded.phone || null,
    provider: decoded.app_metadata?.provider || 'email', // 'google' | 'phone' | 'email'
  };
}

module.exports = { verifySupabaseToken };
