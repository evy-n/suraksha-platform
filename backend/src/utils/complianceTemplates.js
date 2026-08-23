// =====================================================================
// COMPLIANCE CHECKLIST TEMPLATES
// Jab ek naya company sign up karta hai, hum uske "sector" ke hisaab se
// ek default checklist bana dete hain. Yeh woh checklist items hain.
// Baad mein Admin panel se in templates ko edit/expand kiya ja sakta hai
// (V2 feature — abhi yeh hardcoded hai, jaisa MVP mein hona chahiye).
// =====================================================================

const BASE_CHECKLIST = [
  { title: 'Draft and publish a DPDPA-compliant Privacy Policy', category: 'DOCUMENTATION' },
  { title: 'Install consent collection widget on your website/app', category: 'CONSENT' },
  { title: 'Map what personal data you collect and where it is stored', category: 'DOCUMENTATION' },
  { title: 'Set up a process to handle data deletion/access requests', category: 'CONSENT' },
  { title: 'Enable basic endpoint protection (antivirus) on all devices', category: 'SECURITY' },
  { title: 'Set up email security / phishing protection', category: 'SECURITY' },
  { title: 'Run your first website vulnerability scan', category: 'SECURITY' },
  { title: 'Assign an internal person as point-of-contact for data requests', category: 'DOCUMENTATION' },
  { title: 'Complete basic employee security awareness training', category: 'TRAINING' },
  { title: 'Prepare a breach-response plan (who to notify, within 72 hours)', category: 'DOCUMENTATION' },
];

const SECTOR_EXTRAS = {
  healthcare: [
    { title: 'Encrypt patient health records at rest and in transit', category: 'SECURITY' },
    { title: 'Review third-party lab/diagnostic data-sharing agreements', category: 'DOCUMENTATION' },
  ],
  retail: [
    { title: 'Secure payment data flow (PCI-DSS aligned practices)', category: 'SECURITY' },
    { title: 'Review consent language for marketing/SMS campaigns', category: 'CONSENT' },
  ],
  manufacturing: [
    { title: 'Segment OT (factory) network from corporate IT network', category: 'SECURITY' },
    { title: 'Review vendor/supplier data-sharing contracts', category: 'DOCUMENTATION' },
  ],
  saas: [
    { title: 'Review sub-processor list and update Data Processing Agreements', category: 'DOCUMENTATION' },
    { title: 'Enable audit logging on production database access', category: 'SECURITY' },
  ],
};

function getChecklistForSector(sector) {
  const extras = SECTOR_EXTRAS[sector] || [];
  return [...BASE_CHECKLIST, ...extras];
}

module.exports = { getChecklistForSector };
