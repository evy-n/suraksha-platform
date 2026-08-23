// =====================================================================
// PDF GENERATOR
// PDFKit library use karke hum yahan 2 tarah ke documents generate
// karte hain:
//   1. Privacy Policy (company details ke hisaab se auto-filled)
//   2. Compliance Certificate (jab company ka score achha ho)
// Files "generated-documents/" folder mein save hoti hain, aur unka
// path Document table mein store hota hai (documents.controller.js dekho)
// =====================================================================
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, '..', '..', 'generated-documents');

// Ensure folder exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function generatePrivacyPolicyPDF(company) {
  return new Promise((resolve, reject) => {
    const fileName = `privacy-policy-${company.id}-${Date.now()}.pdf`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    doc.fontSize(20).text(`Privacy Policy — ${company.name}`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).fillColor('gray').text(`Generated on ${new Date().toLocaleDateString('en-IN')}`, { align: 'center' });
    doc.moveDown();

    // ---- DRAFT / REVIEW-REQUIRED NOTICE ----
    // This document is generated from a standard template + whatever
    // the company told SuRaksha — it does NOT verify actual practices
    // (does this company really encrypt data at rest? do they actually
    // never share data with third parties? what's their real grievance
    // SLA?). Publishing template defaults as if they were confirmed
    // facts is a real legal risk for the company using this tool, so
    // every section that asserts a specific practice is flagged below
    // for the company to confirm or edit before this goes live.
    doc.fontSize(10).fillColor('#B45309').font('Helvetica-Bold').text(
      'DRAFT — REVIEW BEFORE PUBLISHING: This policy was auto-generated from standard defaults and the ' +
      'information you provided. Sections marked [CONFIRM] state specific practices (data sharing, security ' +
      'measures, grievance timelines) that SuRaksha cannot verify — edit them to accurately describe what your ' +
      'organization actually does before publishing this policy.',
      { align: 'left' }
    );
    doc.moveDown(2);

    doc.fillColor('black').fontSize(12);

    doc.font('Helvetica-Bold').text('1. Introduction');
    doc.font('Helvetica').text(
      `${company.name} ("we", "us", "our") is committed to protecting the personal data of our customers, ` +
      `employees, and visitors in accordance with India's Digital Personal Data Protection Act, 2023 (DPDPA).`
    );
    doc.moveDown();

    doc.font('Helvetica-Bold').text('2. Data We Collect');
    doc.font('Helvetica').text(
      'Depending on your interaction with us, we may collect: name, contact details (email/phone), ' +
      'billing/payment information, and usage data collected through our website or app.'
    );
    doc.moveDown();

    doc.font('Helvetica-Bold').text('3. Purpose of Collection [CONFIRM]');
    doc.font('Helvetica').text(
      'We use your data strictly for providing our services, processing transactions, customer support, ' +
      'and legal/regulatory compliance. We do not sell personal data to third parties.'
    );
    doc.moveDown();

    doc.font('Helvetica-Bold').text('4. Your Rights');
    doc.font('Helvetica').text(
      'Under the DPDPA, you have the right to access, correct, and request deletion of your personal data. ' +
      `To exercise these rights, contact us at the details provided on our website.`
    );
    doc.moveDown();

    doc.font('Helvetica-Bold').text('5. Data Security [CONFIRM]');
    doc.font('Helvetica').text(
      'We implement reasonable security safeguards including encryption, access controls, and regular ' +
      'security assessments to protect your personal data from unauthorized access or breaches.'
    );
    doc.moveDown();

    doc.font('Helvetica-Bold').text('6. Grievance Redressal [CONFIRM]');
    doc.font('Helvetica').text(
      'For any grievances related to your personal data, please reach out to our designated point of contact. ' +
      'We aim to resolve all grievances within 30 days.'
    );
    doc.moveDown(2);

    doc.fontSize(9).fillColor('#666666').font('Helvetica-Oblique').text(
      'This is a SuRaksha-generated template based on standard practices, not a verified statement of this ' +
      `organization's actual data-handling practices. ${company.name} is responsible for confirming every ` +
      'section above accurately reflects reality before publishing this policy.'
    );

    doc.end();

    stream.on('finish', () => resolve({ fileName, filePath }));
    stream.on('error', reject);
  });
}

function generateComplianceCertificatePDF(company, scorePercent) {
  return new Promise((resolve, reject) => {
    const fileName = `certificate-${company.id}-${Date.now()}.pdf`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40).stroke();

    doc.fontSize(22).font('Helvetica-Bold').text('SuRaksha Compliance Readiness Assessment', {
      align: 'center',
    });
    doc.moveDown(2);

    doc.fontSize(14).font('Helvetica').text('This confirms that', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(20).font('Helvetica-Bold').text(company.name, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(14).font('Helvetica').text(
      `has completed a self-assessment showing ${scorePercent}% readiness against DPDPA-aligned data ` +
      'protection controls,',
      { align: 'center' }
    );
    doc.text('as tracked on the SuRaksha Compliance Platform.', { align: 'center' });

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#666666').font('Helvetica-Oblique').text(
      'This is a platform-generated self-assessment based on controls the organization has marked complete ' +
      'within SuRaksha. It is not an independent audit, legal certification, or regulatory approval, and does ' +
      'not itself guarantee compliance with the Digital Personal Data Protection Act, 2023 or any other law.',
      { align: 'center' }
    );

    doc.moveDown(1);
    doc.fontSize(10).fillColor('gray').font('Helvetica').text(`Issued on ${new Date().toLocaleDateString('en-IN')}`, { align: 'center' });

    doc.end();

    stream.on('finish', () => resolve({ fileName, filePath }));
    stream.on('error', reject);
  });
}

function generateVendorQuestionnairePDF(company, answers) {
  return new Promise((resolve, reject) => {
    const fileName = `vendor-questionnaire-${company.id}-${Date.now()}.pdf`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    doc.fontSize(18).font('Helvetica-Bold').text(`Vendor Security Questionnaire`, { align: 'center' });
    doc.fontSize(12).font('Helvetica').text(company.name, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(9).fillColor('gray').text(`Auto-generated on ${new Date().toLocaleDateString('en-IN')} based on current compliance/security data`, { align: 'center' });
    doc.moveDown(2);
    doc.fillColor('black');

    answers.forEach((qa, i) => {
      doc.font('Helvetica-Bold').fontSize(11).text(`${i + 1}. ${qa.question}`);
      const answerColor = qa.answer === 'Yes' ? '#16A34A' : qa.answer === 'No' ? '#DC2626' : '#6B7280';
      doc.font('Helvetica-Bold').fillColor(answerColor).text(`   Answer: ${qa.answer}`);
      doc.font('Helvetica').fillColor('black').fontSize(9).text(`   ${qa.basis}`, { indent: 10 });
      doc.moveDown(0.8);
    });

    doc.end();

    stream.on('finish', () => resolve({ fileName, filePath }));
    stream.on('error', reject);
  });
}

module.exports = { generatePrivacyPolicyPDF, generateComplianceCertificatePDF, generateVendorQuestionnairePDF, OUTPUT_DIR };
