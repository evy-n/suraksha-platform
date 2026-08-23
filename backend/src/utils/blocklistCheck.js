// =====================================================================
// BLOCKLIST / REPUTATION CHECK
// Real DNSBL (DNS Blocklist) lookup — classic technique jo har email/
// spam-security tool use karta hai: IP address ko reverse karke ek
// blocklist domain ke against DNS query karte hain. Agar record milta
// hai, matlab IP kisi spam/malware blocklist mein hai.
// =====================================================================
const dns = require('dns').promises;

const BLOCKLISTS = [
  { name: 'Spamhaus ZEN', zone: 'zen.spamhaus.org' },
  { name: 'SpamCop', zone: 'bl.spamcop.net' },
  { name: 'Barracuda', zone: 'b.barracudacentral.org' },
];

function reverseIp(ip) {
  return ip.split('.').reverse().join('.');
}

async function checkBlocklist(ip, blocklist) {
  try {
    const query = `${reverseIp(ip)}.${blocklist.zone}`;
    await dns.resolve4(query);
    return { name: blocklist.name, listed: true };
  } catch (e) {
    return { name: blocklist.name, listed: false };
  }
}

async function checkDomainReputation(hostname) {
  let ip;
  try {
    const addresses = await dns.resolve4(hostname);
    ip = addresses[0];
  } catch (e) {
    return { check: 'Blocklist / Reputation', status: 'ERROR', message: 'Could not resolve domain to an IP address.' };
  }

  const results = await Promise.all(BLOCKLISTS.map((bl) => checkBlocklist(ip, bl)));
  const listedOn = results.filter((r) => r.listed).map((r) => r.name);

  if (listedOn.length === 0) {
    return { check: 'Blocklist / Reputation', status: 'PASS', message: `IP (${ip}) is not listed on any of ${BLOCKLISTS.length} major spam/malware blocklists.` };
  }
  return {
    check: 'Blocklist / Reputation', status: 'FAIL',
    message: `IP (${ip}) is listed on: ${listedOn.join(', ')}. This can hurt email deliverability and indicates possible compromise — request delisting after fixing the root cause.`,
  };
}

module.exports = { checkDomainReputation };
