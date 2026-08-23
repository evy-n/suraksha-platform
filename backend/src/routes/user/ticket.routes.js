// =====================================================================
// SUPPORT TICKET ROUTES (User side) — Base path: /api/user/tickets
// =====================================================================
const express = require('express');
const router = express.Router();
const { createTicket, listTickets, getTicket, replyToTicket } = require('../../controllers/user/ticket.controller');

router.post('/', createTicket);           // POST /api/user/tickets
router.get('/', listTickets);             // GET  /api/user/tickets
router.get('/:id', getTicket);            // GET  /api/user/tickets/:id
router.post('/:id/reply', replyToTicket); // POST /api/user/tickets/:id/reply

module.exports = router;
