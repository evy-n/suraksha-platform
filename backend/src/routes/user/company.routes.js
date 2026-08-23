// =====================================================================
// COMPANY ROUTES — Base path: /api/user/company
// =====================================================================
const express = require('express');
const router = express.Router();
const { getCompany, updateCompany } = require('../../controllers/user/company.controller');

router.get('/', getCompany);      // GET   /api/user/company
router.patch('/', updateCompany); // PATCH /api/user/company

module.exports = router;
