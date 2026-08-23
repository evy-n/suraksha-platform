// =====================================================================
// NOTIFICATION SETTINGS ROUTES — Base path: /api/user/notifications
// =====================================================================
const express = require('express');
const router = express.Router();
const { getSettings, updateSettings } = require('../../controllers/user/notificationSettings.controller');

router.get('/settings', getSettings);      // GET   /api/user/notifications/settings
router.patch('/settings', updateSettings); // PATCH /api/user/notifications/settings

module.exports = router;
