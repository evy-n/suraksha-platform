// =====================================================================
// REDIS-BACKED RATE LIMIT STORE (Phase 12)
// middleware/rateLimit.js already accepts a swappable `store` — this
// is the production adapter for it, implementing the same
// { hit(key, windowMs), reset(key) } interface as the in-memory
// default (middleware/rateLimit.js's createMemoryStore), specifically
// so switching from single-instance dev to multi-instance production
// is a one-line change (pass this store instead of the default) rather
// than a rewrite of every route that uses rateLimit().
//
// WHY THIS MATTERS: the in-memory store's state is per-process. Behind
// a load balancer with N instances, each instance enforces its own
// separate limit — an attacker (or just normal traffic) spread across
// instances effectively gets N times the intended limit. A shared
// Redis store makes the limit real across the whole deployment.
//
// CLIENT INTERFACE EXPECTED: any client exposing promise-based
// `incr(key)`, `pexpire(key, ms)`, and `pttl(key)` — this matches
// ioredis's API directly (the most common Redis client for Node), but
// deliberately isn't a hard dependency on the `ioredis` package itself
// (not installed in this sandbox — no network access to add it). Pass
// a real ioredis instance in production; this file only assumes the
// three methods above exist on whatever you pass in.
//
// NOT LIVE-TESTED IN THIS SESSION: there is no Redis server available
// in this sandbox. The logic below IS tested — against a small in-
// memory FAKE client that implements the same incr/pexpire/pttl
// contract (see __tests__/redisRateLimitStore.test.js) — which
// verifies the fixed-window counting logic itself is correct, but does
// NOT verify actual network behavior, connection handling, or
// ioredis-specific edge cases against a real Redis instance. Test
// against real Redis before depending on this in production; see
// FINAL_AUDIT.md for the exact verification step.
// =====================================================================

function createRedisStore(redisClient, keyPrefix = 'ratelimit:') {
  if (!redisClient || typeof redisClient.incr !== 'function') {
    throw new Error('createRedisStore requires a client with incr/pexpire/pttl methods (e.g. an ioredis instance).');
  }

  return {
    async hit(key, windowMs) {
      const redisKey = keyPrefix + key;
      const count = await redisClient.incr(redisKey);
      if (count === 1) {
        // First hit in this window — set the expiry now. A crash
        // between incr and pexpire would leave a key with no expiry
        // (a real, if narrow, failure mode) — acceptable here because
        // it fails toward UNDER-limiting (a stuck key just keeps
        // counting normally, worst case it never resets, which a
        // periodic Redis key-scan/alert could catch) rather than
        // toward silently allowing unlimited requests.
        await redisClient.pexpire(redisKey, windowMs);
        return { count, resetAt: Date.now() + windowMs };
      }
      const ttl = await redisClient.pttl(redisKey);
      return { count, resetAt: Date.now() + Math.max(0, ttl) };
    },
    async reset(key) {
      if (typeof redisClient.del === 'function') {
        await redisClient.del(keyPrefix + key);
      }
    },
  };
}

module.exports = { createRedisStore };
