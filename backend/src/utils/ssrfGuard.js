// =====================================================================
// SSRF GUARD
// The security scanner accepts a user-supplied URL and then makes real
// outbound network connections to it (HTTP headers, TLS, raw TCP port
// checks). Without validation, an authenticated user could point the
// scanner at 127.0.0.1, 169.254.169.254 (cloud metadata), RFC1918
// ranges, Docker/K8s internal services, etc. and turn this server into
// an internal network reconnaissance proxy.
//
// This module:
//   1. Resolves the hostname to concrete IP addresses (server-side —
//      never trusts client input alone).
//   2. Rejects the target if ANY resolved IP falls in a private/
//      reserved/loopback/link-local/metadata range.
//   3. Returns the validated IP so callers can connect DIRECTLY to that
//      IP (not re-resolve the hostname later) — this closes the
//      classic "DNS rebinding" bypass, where the hostname resolves to
//      a public IP at check-time and a private IP at connect-time.
//
// Every function in securityScanner.js / deepScanChecks.js that makes
// an outbound connection MUST go through assertPublicTarget() first and
// connect to the returned IP, never re-resolve the raw hostname.
// =====================================================================
const dns = require('dns').promises;
const net = require('net');

class SsrfBlockedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SsrfBlockedError';
    this.isSsrfBlock = true;
    // Flows straight through the existing global errorHandler
    // (middleware/errorHandler.js reads err.statusCode) as a clean 400,
    // not a 500 — this is a bad request from the user, not a server bug.
    this.statusCode = 400;
  }
}

// ---- IPv4 private/reserved ranges (CIDR) ----
const IPV4_BLOCKED_RANGES = [
  '0.0.0.0/8',       // "this" network
  '10.0.0.0/8',      // RFC1918
  '100.64.0.0/10',   // CGNAT
  '127.0.0.0/8',      // loopback
  '169.254.0.0/16',  // link-local (includes cloud metadata 169.254.169.254)
  '172.16.0.0/12',   // RFC1918
  '192.0.0.0/24',    // IETF protocol assignments
  '192.0.2.0/24',    // TEST-NET-1
  '192.168.0.0/16',  // RFC1918
  '198.18.0.0/15',   // benchmarking
  '198.51.100.0/24', // TEST-NET-2
  '203.0.113.0/24',  // TEST-NET-3
  '224.0.0.0/4',     // multicast
  '240.0.0.0/4',     // reserved
  '255.255.255.255/32',
];

function ipv4ToLong(ip) {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
}

function isIPv4InRange(ip, cidr) {
  const [range, bitsStr] = cidr.split('/');
  const bits = parseInt(bitsStr, 10);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToLong(ip) & mask) === (ipv4ToLong(range) & mask);
}

function isBlockedIPv4(ip) {
  return IPV4_BLOCKED_RANGES.some((cidr) => isIPv4InRange(ip, cidr));
}

function isBlockedIPv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::1') return true; // loopback
  if (lower === '::') return true; // unspecified
  if (lower.startsWith('::ffff:')) {
    // IPv4-mapped IPv6 — unwrap and check the IPv4 rules too
    const mapped = lower.replace('::ffff:', '');
    if (net.isIPv4(mapped) && isBlockedIPv4(mapped)) return true;
  }
  if (lower.startsWith('fe80:') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // link-local
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local (ULA) — private
  if (lower.startsWith('ff')) return true; // multicast
  if (lower.startsWith('64:ff9b::')) return true; // NAT64 — can tunnel to IPv4 private space
  return false;
}

function isBlockedIP(ip) {
  if (net.isIPv4(ip)) return isBlockedIPv4(ip);
  if (net.isIPv6(ip)) return isBlockedIPv6(ip);
  return true; // unknown format — fail closed
}

// Hostnames that should never be scanned regardless of what they resolve to
const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.internal', '.localdomain', '.localhost'];
const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal']);

/**
 * Resolves `hostname` and throws SsrfBlockedError if it is (or resolves
 * to) a private/reserved/loopback/link-local/metadata address.
 * On success, returns { ip, family } — the IP callers MUST connect to
 * directly (do not let http/net re-resolve the hostname).
 */
async function assertPublicTarget(hostname, port) {
  if (!hostname || typeof hostname !== 'string') {
    throw new SsrfBlockedError('No hostname provided.');
  }
  const lowerHost = hostname.toLowerCase().replace(/\.$/, '');

  if (BLOCKED_HOSTNAMES.has(lowerHost) || BLOCKED_HOSTNAME_SUFFIXES.some((s) => lowerHost.endsWith(s))) {
    throw new SsrfBlockedError(`Scanning "${hostname}" is not allowed (internal/local hostname).`);
  }

  // WHATWG URL's `.hostname` keeps IPv6 literals bracketed, e.g.
  // "[::1]" — net.isIP() does NOT recognize the bracketed form (it
  // returns 0), so without stripping brackets here, an IPv6 literal
  // would silently skip the isIP() fast-path below and fall through to
  // dns.lookup('[::1]', ...) instead. That currently happens to fail
  // (Node's resolver rejects the brackets) and so accidentally still
  // gets blocked — but relying on a DNS lookup failure as the actual
  // security boundary is fragile, not a real control. Strip the
  // brackets explicitly so bracketed IPv6 literals are recognized and
  // validated the same deliberate way as every other IP literal below.
  const unwrapped = lowerHost.startsWith('[') && lowerHost.endsWith(']') ? lowerHost.slice(1, -1) : lowerHost;

  // If the "hostname" is actually a literal IP, validate it directly —
  // no DNS lookup needed (and none should be attempted).
  if (net.isIP(unwrapped)) {
    if (isBlockedIP(unwrapped)) {
      throw new SsrfBlockedError(`Scanning "${hostname}" is not allowed (private/reserved IP address).`);
    }
    if (port !== undefined && !isValidPort(port)) {
      throw new SsrfBlockedError('Invalid target port.');
    }
    return { ip: unwrapped, family: net.isIPv6(unwrapped) ? 6 : 4 };
  }

  let addresses;
  try {
    addresses = await dns.lookup(lowerHost, { all: true, verbatim: true });
  } catch (e) {
    throw new SsrfBlockedError(`Could not resolve hostname "${hostname}".`);
  }

  if (!addresses || addresses.length === 0) {
    throw new SsrfBlockedError(`Hostname "${hostname}" did not resolve to any address.`);
  }

  // Reject the WHOLE target if ANY resolved address is private — a
  // multi-A-record host that mixes a public and a private IP is a
  // classic DNS-rebinding setup.
  const blocked = addresses.find((a) => isBlockedIP(a.address));
  if (blocked) {
    throw new SsrfBlockedError(`Scanning "${hostname}" is not allowed (resolves to a private/reserved IP address).`);
  }

  if (port !== undefined && !isValidPort(port)) {
    throw new SsrfBlockedError('Invalid target port.');
  }

  // Prefer an IPv4 result if present for maximum compatibility with the
  // rest of the scanner's socket code.
  const chosen = addresses.find((a) => a.family === 4) || addresses[0];
  return { ip: chosen.address, family: chosen.family };
}

function isValidPort(port) {
  const n = Number(port);
  return Number.isInteger(n) && n > 0 && n <= 65535;
}

module.exports = { assertPublicTarget, isBlockedIP, isBlockedIPv4, isBlockedIPv6, SsrfBlockedError };
