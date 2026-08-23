// =====================================================================
// SECURITY SCANNER (REAL, NOT FAKE) — v4
// Node.js ke BUILT-IN modules (https, tls, dns, net) use karke ek
// website ke against genuine, live checks chalata hai — ab 19 checks,
// 5 categories (Transport / Application / Email / Network / Reputation).
// Har failing check ke saath ab REMEDIATION guidance bhi hai — sirf
// problem nahi, exact fix bhi.
//
// IMPORTANT — INTENDED USE: Yeh sirf apni khud ki website scan karne
// ke liye hai (self-assessment tool), kisi third-party site ko without
// permission scan karne ke liye NAHI.
//
// SCOPE BOUNDARY: Yeh sab PASSIVE/DEFENSIVE checks hain. Koi exploit
// payload (SQLi/XSS/etc.) kabhi nahi bheja jata — yeh ek vulnerability
// scanner nahi, ek SECURITY POSTURE checker hai.
// =====================================================================
const https = require('https');
const http = require('http');
const tls = require('tls');
const dns = require('dns').promises;
const { runDeepScan } = require('./deepScanChecks');
const { checkDomainReputation } = require('./blocklistCheck');
const { detectWaf } = require('./wafDetection');
const { getRemediation } = require('./remediationGuide');
const { assertPublicTarget } = require('./ssrfGuard');

const TIMEOUT_MS = 8000;
const COMMON_PATHS = ['/', '/login', '/contact', '/about'];

// Total 100 points across 19 checks, grouped into 5 categories
const POINTS = {
  https: 8, hsts: 5, csp: 5, frameOptions: 4, contentType: 4, sslValid: 8, noExposedFiles: 4, spf: 5, dmarc: 5, // Core = 48
  portScan: 8, tlsVersion: 7, cookieFlags: 4, serverDisclosure: 3, cveLookup: 5, exposedFilesExpanded: 7, dirListing: 5, subdomains: 4, // Deep = 43
  blocklist: 5, waf: 4, // Reputation = 9
};

function normalizeUrl(input) {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  return new URL(url);
}

// All three functions below connect to `connectIp` — the SSRF-validated
// IP address resolved ONCE in runSecurityScan() via ssrfGuard — rather
// than re-resolving `parsedUrl.hostname` on every request. Re-resolving
// per-request would reopen a DNS-rebinding bypass (hostname could
// resolve to a private IP on a later lookup even though the first
// lookup was public). The original hostname is still sent as the
// Host header / TLS SNI (`servername`) so the right virtual host / cert
// is reached.
function fetchHeaders(parsedUrl, connectIp, pathOverride) {
  return new Promise((resolve) => {
    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        hostname: connectIp,
        servername: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: pathOverride !== undefined ? pathOverride : (parsedUrl.pathname || '/'),
        method: 'GET',
        timeout: TIMEOUT_MS,
        headers: { 'User-Agent': 'SuRaksha-SecurityScanner/4.0 (self-scan tool)', Host: parsedUrl.hostname },
      },
      (res) => {
        resolve({ statusCode: res.statusCode, headers: res.headers });
        res.resume();
      }
    );
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

function getCertInfo(connectIp, hostname, port) {
  return new Promise((resolve) => {
    try {
      const socket = tls.connect(
        { host: connectIp, port: port || 443, servername: hostname, timeout: TIMEOUT_MS, rejectUnauthorized: false },
        () => {
          const cert = socket.getPeerCertificate();
          socket.end();
          if (!cert || Object.keys(cert).length === 0) return resolve(null);
          resolve({ validTo: cert.valid_to, validFrom: cert.valid_from });
        }
      );
      socket.on('timeout', () => { socket.destroy(); resolve(null); });
      socket.on('error', () => resolve(null));
    } catch (e) {
      resolve(null);
    }
  });
}

function checkPathExposed(parsedUrl, connectIp, testPath) {
  return new Promise((resolve) => {
    const lib = parsedUrl.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        hostname: connectIp,
        servername: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: testPath,
        method: 'GET',
        timeout: TIMEOUT_MS,
        headers: { Host: parsedUrl.hostname },
      },
      (res) => { resolve(res.statusCode); res.resume(); }
    );
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function checkEmailSecurity(hostname) {
  const result = { spf: false, dmarc: false, spfRecord: null, dmarcRecord: null };
  try {
    const txtRecords = await dns.resolveTxt(hostname);
    const flat = txtRecords.map((r) => r.join(''));
    const spfRecord = flat.find((r) => r.startsWith('v=spf1'));
    if (spfRecord) { result.spf = true; result.spfRecord = spfRecord; }
  } catch (e) { /* no TXT records / lookup failed — spf stays false */ }
  try {
    const dmarcRecords = await dns.resolveTxt(`_dmarc.${hostname}`);
    const flat = dmarcRecords.map((r) => r.join(''));
    const dmarcRecord = flat.find((r) => r.startsWith('v=DMARC1'));
    if (dmarcRecord) { result.dmarc = true; result.dmarcRecord = dmarcRecord; }
  } catch (e) { /* _dmarc subdomain doesn't exist — dmarc stays false */ }
  return result;
}

function pointsFor(status, pointKey) {
  return status === 'PASS' ? POINTS[pointKey] : 0;
}

async function runSecurityScan(inputUrl) {
  const parsedUrl = normalizeUrl(inputUrl);

  // ---- SSRF GUARD ----
  // Resolve the target ONCE and validate every resolved IP is a public,
  // non-reserved address before making a single outbound request. If
  // this throws, it's an SsrfBlockedError (statusCode 400) and the
  // caller's error handler returns a clean 400 to the user — the scan
  // never starts, no request of any kind is made to the target.
  const { ip: connectIp } = await assertPublicTarget(parsedUrl.hostname);

  const findings = [];
  let score = 0;

  const headerResult = await fetchHeaders(parsedUrl, connectIp);
  const headers = headerResult?.headers || {};

  // ---- CORE CHECKS (1-9) ----
  if (parsedUrl.protocol === 'https:' && headerResult) {
    score += POINTS.https;
    findings.push({ check: 'HTTPS Enforced', status: 'PASS', message: 'Site is served over HTTPS.' });
  } else if (!headerResult) {
    findings.push({ check: 'HTTPS Enforced', status: 'ERROR', message: 'Could not connect to the site to verify.' });
  } else {
    findings.push({ check: 'HTTPS Enforced', status: 'FAIL', message: 'Site is not using HTTPS — data in transit is not encrypted.' });
  }

  if (headers['strict-transport-security']) {
    score += POINTS.hsts;
    findings.push({ check: 'HSTS Header', status: 'PASS', message: 'Strict-Transport-Security header is present.' });
  } else {
    findings.push({ check: 'HSTS Header', status: 'FAIL', message: 'Missing Strict-Transport-Security header.' });
  }

  if (headers['content-security-policy']) {
    score += POINTS.csp;
    findings.push({ check: 'Content-Security-Policy', status: 'PASS', message: 'CSP header is present, helps prevent XSS attacks.' });
  } else {
    findings.push({ check: 'Content-Security-Policy', status: 'FAIL', message: 'Missing Content-Security-Policy header.' });
  }

  if (headers['x-frame-options'] || (headers['content-security-policy'] || '').includes('frame-ancestors')) {
    score += POINTS.frameOptions;
    findings.push({ check: 'Clickjacking Protection', status: 'PASS', message: 'X-Frame-Options (or CSP frame-ancestors) is set.' });
  } else {
    findings.push({ check: 'Clickjacking Protection', status: 'FAIL', message: 'Clickjacking risk — no frame protection set.' });
  }

  if (headers['x-content-type-options'] === 'nosniff') {
    score += POINTS.contentType;
    findings.push({ check: 'MIME-Sniffing Protection', status: 'PASS', message: 'X-Content-Type-Options: nosniff is set.' });
  } else {
    findings.push({ check: 'MIME-Sniffing Protection', status: 'FAIL', message: 'Missing X-Content-Type-Options header.' });
  }

  if (parsedUrl.protocol === 'https:') {
    const certInfo = await getCertInfo(connectIp, parsedUrl.hostname, parsedUrl.port);
    if (certInfo?.validTo) {
      const expiryDate = new Date(certInfo.validTo);
      const daysRemaining = Math.round((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysRemaining > 14) {
        score += POINTS.sslValid;
        findings.push({ check: 'SSL Certificate', status: 'PASS', message: `Certificate valid, expires in ${daysRemaining} days.` });
      } else if (daysRemaining > 0) {
        score += Math.round(POINTS.sslValid / 2);
        findings.push({ check: 'SSL Certificate', status: 'WARNING', message: `Certificate expires soon (${daysRemaining} days).` });
      } else {
        findings.push({ check: 'SSL Certificate', status: 'FAIL', message: 'Certificate has expired!' });
      }
    } else {
      findings.push({ check: 'SSL Certificate', status: 'ERROR', message: 'Could not verify SSL certificate.' });
    }
  } else {
    findings.push({ check: 'SSL Certificate', status: 'SKIPPED', message: 'Not applicable — site is not on HTTPS.' });
  }

  const sensitivePaths = ['/.env', '/.git/config'];
  let anyExposed = false;
  for (const p of sensitivePaths) {
    const statusCode = await checkPathExposed(parsedUrl, connectIp, p);
    if (statusCode === 200) { anyExposed = true; findings.push({ check: 'Exposed Sensitive File', status: 'FAIL', message: `${p} is publicly accessible!` }); }
  }
  if (!anyExposed) {
    score += POINTS.noExposedFiles;
    findings.push({ check: 'Exposed Sensitive Files', status: 'PASS', message: 'No common sensitive files (.env, .git/config) found exposed.' });
  }

  const emailSecurity = await checkEmailSecurity(parsedUrl.hostname);
  if (emailSecurity.spf) { score += POINTS.spf; findings.push({ check: 'SPF Record (Email)', status: 'PASS', message: 'SPF record found.' }); }
  else findings.push({ check: 'SPF Record (Email)', status: 'FAIL', message: 'No SPF record found.' });
  if (emailSecurity.dmarc) { score += POINTS.dmarc; findings.push({ check: 'DMARC Record (Email)', status: 'PASS', message: 'DMARC record found.' }); }
  else findings.push({ check: 'DMARC Record (Email)', status: 'FAIL', message: 'No DMARC record found.' });

  // ---- DEEP SCAN CHECKS (10-17) ----
  const [portScan, tlsVersion, cookieFlags, serverDisclosure, cveLookup, exposedFilesExpanded, dirListing, subdomains] =
    await runDeepScan(parsedUrl, connectIp, headers);

  score += pointsFor(portScan.status, 'portScan'); findings.push(portScan);
  score += pointsFor(tlsVersion.status, 'tlsVersion'); findings.push(tlsVersion);
  score += pointsFor(cookieFlags.status, 'cookieFlags'); findings.push(cookieFlags);
  score += serverDisclosure.status === 'PASS' ? POINTS.serverDisclosure : 0; findings.push(serverDisclosure);
  score += pointsFor(cveLookup.status, 'cveLookup'); findings.push(cveLookup);
  score += pointsFor(exposedFilesExpanded.status, 'exposedFilesExpanded'); findings.push(exposedFilesExpanded);
  score += pointsFor(dirListing.status, 'dirListing'); findings.push(dirListing);
  score += pointsFor(subdomains.status, 'subdomains'); findings.push(subdomains);

  // ---- REPUTATION CHECKS (18-19) — naye ----
  const [blocklistResult, wafResult] = await Promise.all([
    checkDomainReputation(parsedUrl.hostname),
    Promise.resolve(detectWaf(headers)),
  ]);
  score += pointsFor(blocklistResult.status, 'blocklist'); findings.push(blocklistResult);
  score += wafResult.status === 'PASS' ? POINTS.waf : 0; findings.push(wafResult);

  // ---- REMEDIATION: har finding mein "fix" field add karo ----
  const findingsWithFix = findings.map((f) => ({
    ...f,
    fix: (f.status === 'FAIL' || f.status === 'WARNING') ? getRemediation(f.check) : null,
  }));

  // ---- MULTI-PAGE SCAN ----
  const pagesScanned = [];
  for (const path of COMMON_PATHS) {
    const result = await fetchHeaders(parsedUrl, connectIp, path);
    pagesScanned.push({ path, reachable: !!result, statusCode: result?.statusCode ?? null, hstsPresent: !!result?.headers?.['strict-transport-security'] });
  }

  const coverage = {
    automated: [
      'HTTPS enforcement + HSTS + CSP + Clickjacking + MIME-sniffing headers', 'SSL certificate validity + TLS version check',
      'Common + expanded exposed sensitive files (18 paths)', 'SPF + DMARC email records', `${COMMON_PATHS.length} common pages reachability`,
      'Open port scan (8 risky ports)', 'Cookie security flags', 'Server version disclosure + public CVE lookup',
      'Directory listing check', 'Subdomain exposure (8 common subdomains)',
      'IP blocklist/reputation check (3 major DNSBLs)', 'WAF detection',
    ],
    manualVerificationRequired: [
      'DKIM email record (needs your email provider\'s selector)',
      'Employee device security (antivirus, laptop encryption)',
      'Office network/WiFi security', 'Internal database access controls',
      'Third-party vendor security contracts', 'Physical office security',
      'Application-layer vulnerabilities (SQL injection, XSS) — needs licensed penetration testing tools, not this scanner',
    ],
  };

  return { riskScore: Math.min(score, 100), findings: findingsWithFix, scannedUrl: parsedUrl.href, pagesScanned, emailSecurity, coverage };
}

module.exports = { runSecurityScan };
