// =====================================================================
// RATE LIMITER (dependency-free, in-memory)
// The project previously had ZERO rate limiting anywhere — login,
// signup, the security scanner, and the public consent-widget endpoint
// were all callable without limit, enabling brute force, credential
// stuffing, scan abuse, and spam.
//
// This is deliberately a small in-memory fixed-window limiter using
// only Node built-ins — no new dependency to install, so it can be
// verified with `node --test` in any environment (including one with
// no network access to run `npm install`).
//
// PRODUCTION NOTE: in-memory state means limits are per-process. If
// SuRaksha is ever deployed across multiple Node instances/containers,
// swap the `store` below for a shared backend (e.g. Redis) so limits
// are enforced cluster-wide — the `store` interface here is
// intentionally tiny (get/increment) to make that swap easy later.
// This is exactly the kind of thing item #86 (scalability) in the
// audit flags; documenting it here rather than silently shipping a
// single-instance assumption as if it were a solved problem.
// =====================================================================

function createMemoryStore() {
  const hits = new Map(); // key -> { count, resetAt }

  // Periodically sweep expired entries so memory doesn't grow unbounded
  // under sustained traffic. unref() so this timer never keeps the
  // process alive on its own (important for tests/serverless).
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, 60_000);
  if (sweeper.unref) sweeper.unref();

  return {
    hit(key, windowMs) {
      const now = Date.now();
      let entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
        hits.set(key, entry);
      }
      entry.count += 1;
      return { count: entry.count, resetAt: entry.resetAt };
    },
    reset(key) {
      hits.delete(key);
    },
    _size() {
      return hits.size;
    },
  };
}

const defaultStore = createMemoryStore();

/**
 * Creates an Express rate-limiting middleware.
 * @param {object} opts
 * @param {number} opts.windowMs - window size in ms
 * @param {number} opts.max - max requests allowed per window per key
 * @param {string} [opts.message] - error message on limit
 * @param {(req) => string} [opts.keyFn] - how to derive the rate-limit
 *        key from the request. Defaults to IP address. For login/signup
 *        we also key by the submitted email, so an attacker can't
 *        dodge the limit by rotating source IPs against ONE account,
 *        and legitimate users behind a shared/corporate IP aren't all
 *        penalized for one account's failed attempts.
 * @param {object} [opts.store] - swappable store, defaults to the
 *        shared in-memory store above.
 */
function rateLimit({ windowMs, max, message, keyFn, store = defaultStore }) {
  if (!windowMs || !max) {
    throw new Error('rateLimit requires windowMs and max.');
  }
  // async middleware: works transparently whether `store.hit()` returns
  // a plain object (the in-memory store) or a Promise (e.g. the Redis
  // store in redisRateLimitStore.js) — `await`ing a non-Promise value
  // just resolves to that value immediately, so this one code path
  // correctly serves both without the caller needing to know which
  // kind of store it was given.
  return async function rateLimitMiddleware(req, res, next) {
    try {
      const key = (keyFn ? keyFn(req) : req.ip) || 'unknown';
      const { count, resetAt } = await store.hit(key, windowMs);

      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - count)));

      if (count > max) {
        const retryAfterSec = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          error: message || 'Too many requests. Please try again later.',
          retryAfterSeconds: retryAfterSec,
        });
      }
      next();
    } catch (err) {
      // A rate-limit STORE failing (e.g. Redis briefly unreachable)
      // should not itself take the whole route down — fail OPEN
      // (allow the request) rather than blocking all traffic on a
      // transient infra issue. This is a deliberate availability-over-
      // strictness tradeoff for a rate limiter specifically (unlike
      // auth checks, where failing open would be unsafe).
      console.error('[rateLimit] store error, failing open for this request:', err.message);
      next();
    }
  };
}

// Key purely by a request-body field (e.g. email), NOT combined with
// IP. This is deliberate: keying by "ip:email" would let an attacker
// defeat the limit entirely just by rotating source IPs against one
// target account, which is exactly the credential-stuffing scenario
// this exists to stop. Each account gets its own bucket regardless of
// which IP(s) attempt it, so legitimate users on a shared/corporate IP
// also aren't penalized for a different account's failed attempts.
// Combine this with a separate plain IP-based rateLimit() on the same
// route if you also want to cap broad spray attacks from one IP across
// many accounts.
function fieldKey(fieldName) {
  return (req) => String((req.body && req.body[fieldName]) || 'unknown').toLowerCase();
}

module.exports = { rateLimit, createMemoryStore, fieldKey };
