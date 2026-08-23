// =====================================================================
// DPO CHAT ROUTES (Admin side) — Base path: /api/admin/dpo-chat
// =====================================================================
const express = require('express');
const router = express.Router();
const { getInbox, listMessages, sendMessage } = require('../../controllers/admin/dpoChat.controller');
const { requireAdminRole } = require('../../middleware/adminAuth');

// DPO Chat carries confidential customer privacy conversations — only
// DPO and SUPER_ADMIN should be able to read or post in it. SUPPORT/
// SALES admins (who are authenticated and pass adminAuth at the app.js
// mount level) are explicitly excluded here.
const dpoOnly = requireAdminRole('DPO', 'SUPER_ADMIN');

router.get('/inbox', dpoOnly, getInbox);                       // GET  /api/admin/dpo-chat/inbox
router.get('/:companyId/messages', dpoOnly, listMessages);      // GET  /api/admin/dpo-chat/:companyId/messages
router.post('/:companyId/messages', dpoOnly, sendMessage);      // POST /api/admin/dpo-chat/:companyId/messages

module.exports = router;
