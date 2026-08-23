// =====================================================================
// DOCUMENTS CONTROLLER
// "Privacy Policy Generator" aur "Certificates" screens iske through
// kaam karte hain. PDF generate hoke server ke disk pe save hoti hai,
// aur uska record Document table mein bhi save hota hai.
// =====================================================================
const path = require('path');
const prisma = require('../../config/db');
const { generatePrivacyPolicyPDF, generateComplianceCertificatePDF } = require('../../utils/pdfGenerator');

// POST /api/user/documents/privacy-policy
async function generatePrivacyPolicy(req, res, next) {
  try {
    const company = await prisma.company.findUnique({ where: { id: req.user.companyId } });
    if (!company) return res.status(404).json({ error: 'Company not found.' });

    const { fileName, filePath } = await generatePrivacyPolicyPDF(company);

    const document = await prisma.document.create({
      data: {
        companyId: company.id,
        type: 'PRIVACY_POLICY',
        fileName,
        filePath,
      },
    });

    res.status(201).json({
      message: 'Privacy Policy generated successfully.',
      document,
      downloadUrl: `/api/user/documents/${document.id}/download`,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/documents/certificate
async function generateCertificate(req, res, next) {
  try {
    const company = await prisma.company.findUnique({ where: { id: req.user.companyId } });
    const items = await prisma.complianceItem.findMany({ where: { companyId: company.id } });

    const total = items.length;
    const completed = items.filter((i) => i.status === 'COMPLETED').length;
    const scorePercent = total === 0 ? 0 : Math.round((completed / total) * 100);

    if (scorePercent < 50) {
      return res.status(400).json({
        error: `Certificate requires at least 50% compliance. Current score: ${scorePercent}%.`,
      });
    }

    const { fileName, filePath } = await generateComplianceCertificatePDF(company, scorePercent);

    const document = await prisma.document.create({
      data: {
        companyId: company.id,
        type: 'COMPLIANCE_CERTIFICATE',
        fileName,
        filePath,
      },
    });

    res.status(201).json({
      message: 'Certificate generated successfully.',
      document,
      downloadUrl: `/api/user/documents/${document.id}/download`,
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/documents  — list of all generated documents for this company
async function listDocuments(req, res, next) {
  try {
    const documents = await prisma.document.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { generatedAt: 'desc' },
    });
    res.json({ documents });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/documents/:id/download
async function downloadDocument(req, res, next) {
  try {
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document || document.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    res.download(path.resolve(document.filePath), document.fileName);
  } catch (err) {
    next(err);
  }
}

module.exports = { generatePrivacyPolicy, generateCertificate, listDocuments, downloadDocument };
