// =====================================================================
// ENVIRONMENT VALIDATION
// Runs once at startup. In production, refuses to boot if a required
// secret is missing or is still the .env.example placeholder value —
// this is the "fail safely if required production secrets are missing"
// requirement: better to crash on deploy than to silently run with a
// guessable JWT secret or no payment signature verification.
//
// In development/test, missing values only produce a warning (so local
// setup with an empty .env for unused integrations, e.g. Razorpay,
// still works) — the app already handles missing optional integration
// keys gracefully at the call site (see utils/razorpay.js).
// =====================================================================

const REQUIRED_IN_PRODUCTION = ['USER_JWT_SECRET', 'ADMIN_JWT_SECRET', 'DATABASE_URL'];

// Values copied straight from .env.example that must never reach
// production unchanged — these are public in the repo, so shipping
// them live would mean anyone can forge tokens.
const KNOWN_PLACEHOLDER_VALUES = new Set([
  'change_this_user_secret_before_production_use_a_long_random_string',
  'change_this_admin_secret_must_be_different_from_user_secret',
]);

function validateEnv() {
  const isProduction = process.env.NODE_ENV === 'production';
  const missing = [];
  const placeholders = [];

  for (const key of REQUIRED_IN_PRODUCTION) {
    const value = process.env[key];
    if (!value) {
      missing.push(key);
    } else if (KNOWN_PLACEHOLDER_VALUES.has(value)) {
      placeholders.push(key);
    }
  }

  if (process.env.USER_JWT_SECRET && process.env.USER_JWT_SECRET === process.env.ADMIN_JWT_SECRET) {
    // The whole point of having two secrets is that a leaked user token
    // can never be replayed against the admin portal. If they're equal,
    // that guarantee silently disappears.
    placeholders.push('USER_JWT_SECRET/ADMIN_JWT_SECRET (must not be identical)');
  }

  if (missing.length === 0 && placeholders.length === 0) return;

  const lines = [];
  if (missing.length) lines.push(`Missing required environment variable(s): ${missing.join(', ')}`);
  if (placeholders.length) lines.push(`Environment variable(s) still using an unsafe/example value: ${placeholders.join(', ')}`);

  if (isProduction) {
    // Fail closed — do not start the server with unsafe secrets.
    // eslint-disable-next-line no-console
    console.error('[FATAL] Refusing to start in production:\n  ' + lines.join('\n  '));
    process.exit(1);
  } else {
    // eslint-disable-next-line no-console
    console.warn('[WARN] ' + lines.join('\n  ') + '\n  (This is only a warning outside production — set NODE_ENV=production to enforce it.)');
  }
}

module.exports = { validateEnv };
