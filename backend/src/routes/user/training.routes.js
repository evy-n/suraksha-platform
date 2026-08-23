// =====================================================================
// TRAINING ROUTES — Base path: /api/user/training
// =====================================================================
const express = require('express');
const router = express.Router();
const { listModules, markComplete } = require('../../controllers/user/training.controller');

router.get('/modules', listModules);              // GET  /api/user/training/modules
router.post('/modules/:id/complete', markComplete); // POST /api/user/training/modules/:id/complete

module.exports = router;
