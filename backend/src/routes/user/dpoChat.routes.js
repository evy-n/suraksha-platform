// =====================================================================
// DPO CHAT ROUTES (User side) — Base path: /api/user/dpo-chat
// =====================================================================
const express = require('express');
const router = express.Router();
const { listMessages, sendMessage } = require('../../controllers/user/dpoChat.controller');

router.get('/messages', listMessages);  // GET  /api/user/dpo-chat/messages
router.post('/messages', sendMessage);  // POST /api/user/dpo-chat/messages

module.exports = router;
