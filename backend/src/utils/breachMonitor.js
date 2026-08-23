// =====================================================================
// BREACH MONITORING
// Company ke registered emails ko REAL public breach databases ke
// against check karta hai — kya yeh email kisi known data breach mein
// leak hua hai. XposedOrNot ka free, keyless public API use karta hai.
//
// PRIVACY NOTE: Hum email ko third-party API ko bhejte hain check karne
// ke liye — yeh XposedOrNot khud publicly document karta hai ki woh
// email store nahi karte, sirf hash-based lookup karte hain. Isko
// company ko clearly batana chahiye UI mein (already bataya hai).
// =====================================================================
const https = require('https');

function queryXposedOrNot(email) {
  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: 'api.xposedornot.com',
        path: `/v1/check-email/${encodeURIComponent(email)}`,
        method: 'GET',
        timeout: 8000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolve({ statusCode: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ statusCode: res.statusCode, body: null });
          }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
    req.end();
  });
}

// Ek email check karta hai, real API se
async function checkEmailBreach(email) {
  const result = await queryXposedOrNot(email);

  if (!result) {
    return { email, status: 'ERROR', message: 'Could not reach breach-monitoring service — try again later.', breaches: [] };
  }

  // XposedOrNot 404 deta hai jab email kisi breach mein nahi mila —
  // yeh actually GOOD news hai
  if (result.statusCode === 404 || !result.body || !result.body.breaches) {
    return { email, status: 'CLEAN', message: 'No known breaches found for this email.', breaches: [] };
  }

  const breachList = Array.isArray(result.body.breaches?.[0]) ? result.body.breaches[0] : [];
  if (breachList.length === 0) {
    return { email, status: 'CLEAN', message: 'No known breaches found for this email.', breaches: [] };
  }

  return {
    email,
    status: 'EXPOSED',
    message: `Found in ${breachList.length} known breach(es): ${breachList.slice(0, 5).join(', ')}${breachList.length > 5 ? '...' : ''}.`,
    breaches: breachList,
  };
}

// Company ke saare team-member emails check karta hai (parallel)
async function checkCompanyBreaches(emails) {
  const uniqueEmails = [...new Set(emails)].slice(0, 20); // safety cap
  const results = await Promise.all(uniqueEmails.map((e) => checkEmailBreach(e)));
  return results;
}

module.exports = { checkEmailBreach, checkCompanyBreaches };
