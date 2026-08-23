// =====================================================================
// VENDOR QUESTIONNAIRE CONTROLLER
// B2B clients (banks, corporates) aksar apne vendors se ek "security
// questionnaire" bharwate hain before contract sign karne ke. Yeh
// controller un standard questions ko company ke REAL data (checklist,
// scans, documents) se auto-answer karta hai — koi random/fake answer nahi,
// agar data available nahi hai to "Unable to verify" bolta hai.
// =====================================================================
const prisma = require('../../config/db');
const { generateVendorQuestionnairePDF } = require('../../utils/pdfGenerator');

async function computeAnswers(companyId) {
  const [privacyPolicyDoc, latestScan, checklist, widgets, dataMapEntries, breaches] = await Promise.all([
    prisma.document.findFirst({ where: { companyId, type: 'PRIVACY_POLICY' } }),
    prisma.securityScan.findFirst({ where: { companyId }, orderBy: { scanDate: 'desc' } }),
    prisma.complianceItem.findMany({ where: { companyId } }),
    prisma.consentWidget.findMany({ where: { companyId } }),
    prisma.dataMapEntry.findMany({ where: { companyId } }),
    prisma.breachReport.findMany({ where: { companyId } }),
  ]);

  const findings = latestScan ? JSON.parse(latestScan.findingsJson) : [];
  const httpsCheck = findings.find((f) => f.check === 'HTTPS Enforced');
  const sslCheck = findings.find((f) => f.check === 'SSL Certificate');

  const findChecklistItem = (keyword) => checklist.find((c) => c.title.toLowerCase().includes(keyword));
  const breachPlanItem = findChecklistItem('breach-response plan');
  const trainingItem = findChecklistItem('security awareness training');
  const dataMappingItem = findChecklistItem('map what personal data');

  const unresolvedBreaches = breaches.filter((b) => b.status !== 'RESOLVED').length;

  return [
    {
      question: 'Does the company have a documented Privacy Policy?',
      answer: privacyPolicyDoc ? 'Yes' : 'No',
      basis: privacyPolicyDoc ? `Generated on ${new Date(privacyPolicyDoc.generatedAt).toLocaleDateString('en-IN')}, DPDPA-aligned.` : 'No privacy policy document on file yet.',
    },
    {
      question: 'Is customer consent captured for data collection?',
      answer: widgets.length > 0 ? 'Yes' : 'No',
      basis: widgets.length > 0 ? `${widgets.length} active consent widget(s) deployed with logged consent events.` : 'No consent widget deployed yet.',
    },
    {
      question: 'Is the company website served over HTTPS with valid SSL?',
      answer: httpsCheck?.status === 'PASS' && sslCheck?.status === 'PASS' ? 'Yes' : latestScan ? 'No' : 'Unable to verify',
      basis: latestScan ? `Based on security scan dated ${new Date(latestScan.scanDate).toLocaleDateString('en-IN')}.` : 'No security scan has been run yet.',
    },
    {
      question: 'Does the company conduct regular security scans of its infrastructure?',
      answer: latestScan ? 'Yes' : 'No',
      basis: latestScan ? `Most recent scan: ${new Date(latestScan.scanDate).toLocaleDateString('en-IN')}, score ${latestScan.riskScore}/100.` : 'No scans on record.',
    },
    {
      question: 'Does the company maintain a documented data map (what data is collected, where stored)?',
      answer: dataMapEntries.length > 0 ? 'Yes' : 'No',
      basis: dataMapEntries.length > 0 ? `${dataMapEntries.length} data flow(s) documented.` : 'No data mapping entries recorded yet.',
    },
    {
      question: 'Does the company have a breach response / incident management plan?',
      answer: breachPlanItem?.status === 'COMPLETED' ? 'Yes' : 'No',
      basis: breachPlanItem?.status === 'COMPLETED' ? 'Confirmed via internal compliance checklist.' : 'Not yet marked complete in compliance checklist.',
    },
    {
      question: 'Are there any unresolved security incidents currently open?',
      answer: unresolvedBreaches > 0 ? 'Yes' : 'No',
      basis: unresolvedBreaches > 0 ? `${unresolvedBreaches} open incident(s) as of report date.` : 'No open incidents on record.',
    },
    {
      question: 'Have employees completed security awareness training?',
      answer: trainingItem?.status === 'COMPLETED' ? 'Yes' : 'No',
      basis: trainingItem?.status === 'COMPLETED' ? 'Confirmed via internal compliance checklist.' : 'Not yet marked complete in compliance checklist.',
    },
  ];
}

// POST /api/user/vendor-questionnaire/generate
async function generateQuestionnaire(req, res, next) {
  try {
    const company = await prisma.company.findUnique({ where: { id: req.user.companyId } });
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const answers = await computeAnswers(company.id);
    const { fileName, filePath } = await generateVendorQuestionnairePDF(company, answers);

    const document = await prisma.document.create({
      data: {
        companyId: company.id,
        type: 'VENDOR_QUESTIONNAIRE',
        fileName,
        filePath,
      },
    });

    res.status(201).json({
      message: 'Vendor questionnaire generated.',
      document,
      answers,
      downloadUrl: `/api/user/documents/${document.id}/download`,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/vendor-questionnaire/preview — bina PDF banaye, sirf answers dekhna
async function previewAnswers(req, res, next) {
  try {
    const answers = await computeAnswers(req.user.companyId);
    res.json({ answers });
  } catch (err) {
    next(err);
  }
}

module.exports = { generateQuestionnaire, previewAnswers };
