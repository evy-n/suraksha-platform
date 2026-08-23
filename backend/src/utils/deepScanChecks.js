// =====================================================================
// DEEP SCAN CHECKS
// Yeh "Advanced" security checks hain jo basic scanner (securityScanner.js)
// ke upar add hote hain. Sab REAL network/DNS calls hain — koi fake data
// nahi. Node ke built-in modules (net, tls, dns, https) se banaye hain.
//
// SCOPE BOUNDARY (important): Yeh sab DEFENSIVE/passive checks hain —
// port reachability, header inspection, DNS lookups, public CVE database
// query. Isme KAHI BHI exploit payloads (SQLi, XSS, etc.) nahi bheje
// jaate — yeh sirf "kya expose hai" check karta hai, "kya exploit hota
// hai" nahi. Yeh boundary jaan-bujh kar hai.
// =====================================================================
const net = require('net');
const tls = require('tls');
const https = require('https');
const http = require('http');
const dns = require('dns').promises;
// NOTE: SSRF validation happens once in securityScanner.js (via
// ssrfGuard.assertPublicTarget), which then passes the validated
// `connectIp` into runDeepScan(). Every socket-opening check in this
// file connects to that IP directly rather than re-resolving the
// hostname — see runDeepScan() below for why that matters.

const PORT_TIMEOUT_MS = 1500;
const RISKY_PORTS = [
  { port: 21, name: 'FTP' },
  { port: 23, name: 'Telnet' },
  { port: 3306, name: 'MySQL' },
  { port: 3389, name: 'RDP' },
  { port: 5432, name: 'PostgreSQL' },
  { port: 6379, name: 'Redis' },
  { port: 9200, name: 'Elasticsearch' },
  { port: 27017, name: 'MongoDB' },
];

const EXPOSED_FILE_PATHS = [
  '/.env', '/.git/config', '/.git/HEAD', '/.DS_Store', '/wp-config.php.bak',
  '/backup.sql', '/.htpasswd', '/.aws/credentials', '/id_rsa', '/config.json.bak',
  '/docker-compose.yml', '/.npmrc',
];

const COMMON_SUBDOMAINS = ['admin', 'staging', 'dev', 'test', 'api', 'internal', 'vpn', 'portal'];
const DIRECTORY_LISTING_PATHS = ['/uploads/', '/images/', '/assets/', '/backup/', '/files/'];

// ---- 1. PORT SCAN — kaunse risky ports publicly open hain ----
// IMPORTANT: connects to the pre-validated `connectIp`, never re-resolves
// `hostname` — this is what actually prevents SSRF/DNS-rebinding here,
// since this function is the one that opens raw TCP sockets to
// arbitrary ports (the highest-risk primitive in the whole scanner).
function checkPort(connectIp, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let resolved = false;
    socket.setTimeout(PORT_TIMEOUT_MS);
    socket.on('connect', () => { resolved = true; socket.destroy(); resolve(true); });
    socket.on('timeout', () => { if (!resolved) { socket.destroy(); resolve(false); } });
    socket.on('error', () => { if (!resolved) resolve(false); });
    socket.connect(port, connectIp);
  });
}

async function runPortScan(connectIp) {
  const results = await Promise.all(RISKY_PORTS.map((p) => checkPort(connectIp, p.port)));
  const openPorts = RISKY_PORTS.filter((_, i) => results[i]);
  if (openPorts.length === 0) {
    return { check: 'Open Port Scan', status: 'PASS', message: `None of ${RISKY_PORTS.length} commonly-risky ports (FTP, Telnet, database ports, etc.) are publicly reachable.` };
  }
  return {
    check: 'Open Port Scan', status: 'FAIL',
    message: `${openPorts.length} risky port(s) publicly open: ${openPorts.map((p) => `${p.name} (${p.port})`).join(', ')}. These should typically be firewalled from the public internet.`,
  };
}

// ---- 2. TLS VERSION — kya purana/weak TLS 1.0 abhi bhi accept hota hai ----
// `host` is the validated IP to connect to; `servername` stays the
// original hostname so SNI/cert validation still targets the right site.
function tryTlsVersion(connectIp, hostname, minVersion, maxVersion) {
  return new Promise((resolve) => {
    try {
      const socket = tls.connect({ host: connectIp, port: 443, servername: hostname, minVersion, maxVersion, timeout: PORT_TIMEOUT_MS, rejectUnauthorized: false }, () => {
        socket.end();
        resolve(true);
      });
      socket.on('timeout', () => { socket.destroy(); resolve(false); });
      socket.on('error', () => resolve(false));
    } catch (e) {
      resolve(false);
    }
  });
}

async function checkTlsVersion(connectIp, hostname) {
  const acceptsOldTls = await tryTlsVersion(connectIp, hostname, 'TLSv1', 'TLSv1');
  if (acceptsOldTls) {
    return { check: 'TLS Version', status: 'FAIL', message: 'Server still accepts deprecated TLS 1.0 connections — should be disabled (TLS 1.2+ only recommended).' };
  }
  return { check: 'TLS Version', status: 'PASS', message: 'Deprecated TLS 1.0 is not accepted — good.' };
}

// ---- 3. COOKIE SECURITY FLAGS ----
function checkCookieFlags(setCookieHeaders) {
  if (!setCookieHeaders || setCookieHeaders.length === 0) {
    return { check: 'Cookie Security Flags', status: 'SKIPPED', message: 'No cookies were set on the homepage to check.' };
  }
  const issues = [];
  setCookieHeaders.forEach((cookie) => {
    const name = cookie.split('=')[0];
    if (!/secure/i.test(cookie)) issues.push(`${name} missing Secure flag`);
    if (!/httponly/i.test(cookie)) issues.push(`${name} missing HttpOnly flag`);
    if (!/samesite/i.test(cookie)) issues.push(`${name} missing SameSite attribute`);
  });
  if (issues.length === 0) {
    return { check: 'Cookie Security Flags', status: 'PASS', message: 'All cookies have Secure, HttpOnly, and SameSite attributes set.' };
  }
  return { check: 'Cookie Security Flags', status: 'FAIL', message: issues.slice(0, 3).join('; ') + (issues.length > 3 ? `, +${issues.length - 3} more` : '') };
}

// ---- 4. SERVER VERSION DISCLOSURE ----
function checkServerDisclosure(headers) {
  const serverHeader = headers['server'];
  const poweredBy = headers['x-powered-by'];
  if (!serverHeader && !poweredBy) {
    return { check: 'Server Version Disclosure', status: 'PASS', message: 'No Server or X-Powered-By header leaking software details.', serverString: null };
  }
  const disclosed = [serverHeader, poweredBy].filter(Boolean).join(', ');
  return { check: 'Server Version Disclosure', status: 'WARNING', message: `Server discloses: "${disclosed}" — attackers can target known vulnerabilities for this exact version.`, serverString: serverHeader };
}

// ---- 5. KNOWN CVE LOOKUP (real public NVD API, best-effort keyword match) ----
function queryNvd(keyword) {
  return new Promise((resolve) => {
    const path = `/rest/json/cves/2.0?keywordSearch=${encodeURIComponent(keyword)}&resultsPerPage=3`;
    const req = https.request({ hostname: 'services.nvd.nist.gov', path, method: 'GET', timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(null);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function checkKnownCves(serverString) {
  if (!serverString) {
    return { check: 'Known CVE Lookup', status: 'PASS', message: 'No server/version string was disclosed to look up — this is actually good for security (nothing to fingerprint).' };
  }
  const result = await queryNvd(serverString);
  if (!result || !result.vulnerabilities) {
    return { check: 'Known CVE Lookup', status: 'ERROR', message: 'Could not reach the public CVE database (NVD) — try again later.' };
  }
  if (result.vulnerabilities.length === 0) {
    return { check: 'Known CVE Lookup', status: 'PASS', message: `No known CVEs found matching "${serverString}" (best-effort keyword search, not exact version-matched).` };
  }
  const ids = result.vulnerabilities.map((v) => v.cve.id).join(', ');
  return { check: 'Known CVE Lookup', status: 'WARNING', message: `Found ${result.vulnerabilities.length} potentially related CVE(s): ${ids}. This is a keyword match, not a precise version match — please verify manually.` };
}

// ---- 6. EXPANDED EXPOSED FILES ----
// Connects to `connectIp` (pre-validated) while sending the original
// hostname as the Host header / TLS servername.
function checkPathStatus(parsedUrl, connectIp, testPath) {
  return new Promise((resolve) => {
    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: connectIp,
      servername: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: testPath,
      method: 'GET',
      timeout: PORT_TIMEOUT_MS,
      headers: { Host: parsedUrl.hostname },
    }, (res) => {
      resolve(res.statusCode);
      res.resume();
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function checkExpandedExposedFiles(parsedUrl, connectIp) {
  const results = await Promise.all(EXPOSED_FILE_PATHS.map((p) => checkPathStatus(parsedUrl, connectIp, p)));
  const exposed = EXPOSED_FILE_PATHS.filter((_, i) => results[i] === 200);
  if (exposed.length === 0) {
    return { check: 'Expanded Exposed Files', status: 'PASS', message: `None of ${EXPOSED_FILE_PATHS.length} additional sensitive file paths are exposed.` };
  }
  return { check: 'Expanded Exposed Files', status: 'FAIL', message: `Publicly exposed: ${exposed.join(', ')}.` };
}

// ---- 7. DIRECTORY LISTING ----
function fetchBody(parsedUrl, connectIp, testPath) {
  return new Promise((resolve) => {
    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const req = lib.request({
      hostname: connectIp,
      servername: parsedUrl.hostname,
      port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
      path: testPath,
      method: 'GET',
      timeout: PORT_TIMEOUT_MS,
      headers: { Host: parsedUrl.hostname },
    }, (res) => {
      let data = '';
      res.on('data', (c) => { if (data.length < 2000) data += c; });
      res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function checkDirectoryListing(parsedUrl, connectIp) {
  const results = await Promise.all(DIRECTORY_LISTING_PATHS.map((p) => fetchBody(parsedUrl, connectIp, p)));
  const listed = DIRECTORY_LISTING_PATHS.filter((_, i) => {
    const r = results[i];
    return r && r.statusCode === 200 && /index of \/|<title>index of/i.test(r.body);
  });
  if (listed.length === 0) {
    return { check: 'Directory Listing', status: 'PASS', message: 'No open directory listings found on common folder paths.' };
  }
  return { check: 'Directory Listing', status: 'FAIL', message: `Directory listing enabled at: ${listed.join(', ')} — file/folder contents are publicly browsable.` };
}

// ---- 8. SUBDOMAIN EXPOSURE ----
// Note: this only performs DNS lookups (dns.resolve4), it never opens a
// TCP/TLS connection to a discovered subdomain — so it doesn't need
// connectIp/SSRF validation the way the other checks do. It's purely
// informational (which subdomains publicly resolve).
async function checkSubdomains(hostname) {
  const rootDomain = hostname.replace(/^www\./, '');
  const results = await Promise.all(
    COMMON_SUBDOMAINS.map(async (sub) => {
      try {
        await dns.resolve4(`${sub}.${rootDomain}`);
        return sub;
      } catch (e) {
        return null;
      }
    })
  );
  const found = results.filter(Boolean);
  if (found.length === 0) {
    return { check: 'Subdomain Exposure', status: 'PASS', message: `None of ${COMMON_SUBDOMAINS.length} common subdomains (admin, staging, dev, etc.) resolve — good.` };
  }
  return { check: 'Subdomain Exposure', status: 'WARNING', message: `Found subdomains: ${found.map((s) => `${s}.${rootDomain}`).join(', ')} — verify these are intentionally public and properly secured.` };
}

// ---- Orchestrator: sab deep checks parallel mein chalao ----
// `connectIp` is the SSRF-validated IP resolved once by the caller
// (securityScanner.js via ssrfGuard.assertPublicTarget) — every check
// here that opens a real socket connects to that IP directly instead of
// re-resolving `parsedUrl.hostname`, which is what actually closes the
// DNS-rebinding bypass (hostname resolves to a public IP at
// validation-time, then to a private IP at connect-time).
async function runDeepScan(parsedUrl, connectIp, homepageHeaders) {
  const setCookie = homepageHeaders['set-cookie'];
  const serverCheck = checkServerDisclosure(homepageHeaders);

  const [portScan, tlsVersion, cookieFlags, cveLookup, exposedFiles, dirListing, subdomains] = await Promise.all([
    runPortScan(connectIp),
    checkTlsVersion(connectIp, parsedUrl.hostname),
    Promise.resolve(checkCookieFlags(setCookie)),
    checkKnownCves(serverCheck.serverString),
    checkExpandedExposedFiles(parsedUrl, connectIp),
    checkDirectoryListing(parsedUrl, connectIp),
    checkSubdomains(parsedUrl.hostname),
  ]);

  return [portScan, tlsVersion, cookieFlags, serverCheck, cveLookup, exposedFiles, dirListing, subdomains];
}

module.exports = { runDeepScan };
