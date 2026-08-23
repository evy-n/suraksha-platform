// =====================================================================
// DOCUMENTS ROUTES — Base path: /api/user/documents
// =====================================================================
const express = require('express');
const router = express.Router();
const {
  generatePrivacyPolicy,
  generateCertificate,
  listDocuments,
  downloadDocument,
} = require('../../controllers/user/documents.controller');

router.post('/privacy-policy', generatePrivacyPolicy);  // POST /api/user/documents/privacy-policy
router.post('/certificate', generateCertificate);       // POST /api/user/documents/certificate
router.get('/', listDocuments);                          // GET  /api/user/documents
router.get('/:id/download', downloadDocument);           // GET  /api/user/documents/:id/download

module.exports = router;
