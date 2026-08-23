// =====================================================================
// DATA MAP ROUTES — Base path: /api/user/data-map
// =====================================================================
const express = require('express');
const router = express.Router();
const { createEntry, listEntries, deleteEntry } = require('../../controllers/user/dataMap.controller');

router.post('/', createEntry);     // POST   /api/user/data-map
router.get('/', listEntries);      // GET    /api/user/data-map
router.delete('/:id', deleteEntry); // DELETE /api/user/data-map/:id

module.exports = router;
