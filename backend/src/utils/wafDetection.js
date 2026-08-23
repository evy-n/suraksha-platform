// =====================================================================
// WAF DETECTION
// Passive check — koi exploit payload nahi bhejte, sirf response
// headers mein common WAF/CDN-security providers ke signatures dhoondte
// hain (Cloudflare, Sucuri, Akamai, AWS, Incapsula/Imperva).
// =====================================================================

function detectWaf(headers) {
  const signatures = [
    { name: 'Cloudflare', check: () => !!headers['cf-ray'] || (headers['server'] || '').toLowerCase().includes('cloudflare') },
    { name: 'Sucuri', check: () => !!headers['x-sucuri-id'] || !!headers['x-sucuri-cache'] },
    { name: 'AWS WAF/CloudFront', check: () => !!headers['x-amz-cf-id'] },
    { name: 'Akamai', check: () => !!headers['x-akamai-transformed'] || (headers['server'] || '').toLowerCase().includes('akamaighost') },
    { name: 'Imperva/Incapsula', check: () => !!headers['x-iinfo'] || (headers['set-cookie'] || []).some?.((c) => c.includes('incap_ses')) },
  ];

  const detected = signatures.filter((s) => {
    try { return s.check(); } catch (e) { return false; }
  }).map((s) => s.name);

  if (detected.length > 0) {
    return { check: 'WAF Detection', status: 'PASS', message: `Web Application Firewall detected: ${detected.join(', ')} — provides an extra layer of protection.` };
  }
  return { check: 'WAF Detection', status: 'WARNING', message: 'No common WAF/CDN-security signatures detected. A WAF (like Cloudflare, free tier available) adds meaningful protection against common attacks.' };
}

module.exports = { detectWaf };
