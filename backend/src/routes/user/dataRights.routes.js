// =====================================================================
// DATA RIGHTS ROUTES — Base path: /api/user/data-rights
// =====================================================================
const express = require('express');
const router = express.Router();
const { createRequest, listRequests, updateRequest } = require('../../controllers/user/dataRights.controller');

router.post('/', createRequest);      // POST  /api/user/data-rights
router.get('/', listRequests);        // GET   /api/user/data-rights
router.patch('/:id', updateRequest);  // PATCH /api/user/data-rights/:id

module.exports = router;
