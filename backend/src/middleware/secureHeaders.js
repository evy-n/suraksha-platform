// =====================================================================
// SECURITY HEADERS
// The API previously set no security headers of its own (only `cors`
// was in use). This adds the standard defensive set for a JSON API —
// intentionally NOT a browser-page CSP (this backend serves JSON +
// one static script, not HTML pages), so it won't break anything that
// currently works.
//
// No new dependency (e.g. helmet) — implemented directly so it can be
// verified with `node --check` / a lightweight request test without
// needing `npm install` first.
// =====================================================================
function secureHeaders(req, res, next) {
  // Prevent the browser from MIME-sniffing responses into an
  // unintended content type.
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // This API is not meant to be framed. (The one exception — widget.js
  // and /api/public/* — is deliberately loaded by third-party sites,
  // but it's a <script> src, not a frame, so this is still safe there.)
  res.setHeader('X-Frame-Options', 'DENY');

  // Don't leak the full referring URL (which may contain tokens in
  // query strings on some frontend flows) to third parties.
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Disable powerful browser features by default for any HTML this
  // origin might ever serve.
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  // HSTS: only meaningful (and only safe to send) once this API is
  // actually served over HTTPS in production. Sending it over plain
  // HTTP in local dev is harmless (browsers ignore HSTS on non-HTTPS
  // responses) but we gate it anyway to avoid any confusion in logs.
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }

  next();
}

module.exports = secureHeaders;
