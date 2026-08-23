// =====================================================================
// REQUEST ID (Phase 20 — observability)
// Attaches a unique ID to every request, generated fresh or taken from
// an incoming X-Request-Id header (so a request can be traced across
// a reverse proxy/load balancer that already assigns one). Included in
// every error response and every [ERROR] log line, so a user reporting
// "I got an error" can be matched to the exact server-side log entry —
// previously errors were logged with no way to correlate a specific
// user's report back to a specific log line among thousands.
// =====================================================================
const crypto = require('crypto');

function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  req.requestId = (typeof incoming === 'string' && incoming.length <= 100) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
}

module.exports = requestId;
