// =====================================================================
// PROFILE ROUTES — Base path: /api/user/profile
// =====================================================================
const express = require('express');
const router = express.Router();
const { getProfile, updateProfile } = require('../../controllers/user/profile.controller');

router.get('/', getProfile);      // GET   /api/user/profile
router.patch('/', updateProfile); // PATCH /api/user/profile

module.exports = router;
