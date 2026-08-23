// =====================================================================
// SUPPORT TICKET ROUTES (Admin side) — Base path: /api/admin/tickets
// =====================================================================
const express = require('express');
const router = express.Router();
const { listAllTickets, getTicket, replyToTicket, updateStatus } = require('../../controllers/admin/ticket.controller');

router.get('/', listAllTickets);          // GET   /api/admin/tickets
router.get('/:id', getTicket);            // GET   /api/admin/tickets/:id
router.post('/:id/reply', replyToTicket); // POST  /api/admin/tickets/:id/reply
router.patch('/:id', updateStatus);       // PATCH /api/admin/tickets/:id

module.exports = router;
