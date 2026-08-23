// =====================================================================
// SECURITY SCAN ROUTES — Base path: /api/user/security
// =====================================================================
const express = require('express');
const router = express.Router();
const {
  runScan,
  listScans,
  getMonitoringSettings,
  updateMonitoringSettings,
  checkBreaches,
  updateReportFrequency,
} = require('../../controllers/user/security.controller');
const { rateLimit } = require('../../middleware/rateLimit');

// Each scan makes many real outbound network requests (port scan, TLS
// probes, dozens of path checks) and can take several seconds — an
// unlimited scan endpoint is both an abuse/resource-exhaustion risk and,
// combined with the SSRF guard, the previous "use us as an internal
// port-scanning proxy" risk. Keyed by IP (companyId is only known
// after userAuth already ran, which happens before this route).
const scanLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 6, message: 'Too many scans requested. Please wait a few minutes before scanning again.' });

router.post('/scan', scanLimiter, runScan);              // POST  /api/user/security/scan
router.get('/scans', listScans);                         // GET   /api/user/security/scans
router.get('/monitoring', getMonitoringSettings);        // GET   /api/user/security/monitoring
router.patch('/monitoring', updateMonitoringSettings);   // PATCH /api/user/security/monitoring
router.get('/breach-check', checkBreaches);               // GET   /api/user/security/breach-check
router.patch('/report-frequency', updateReportFrequency); // PATCH /api/user/security/report-frequency

module.exports = router;
