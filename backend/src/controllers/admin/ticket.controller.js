// =====================================================================
// SUPPORT TICKET CONTROLLER (Admin side)
// Admin team saari companies ke tickets ek jagah dekh sakti hai, reply
// kar sakti hai, aur status change kar sakti hai.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/admin/tickets?status=OPEN (optional filter)
async function listAllTickets(req, res, next) {
  try {
    const { status } = req.query;
    const tickets = await prisma.supportTicket.findMany({
      where: status ? { status } : {},
      include: {
        company: { select: { id: true, name: true } },
        replies: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/tickets/:id
async function getTicket(req, res, next) {
  try {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: {
        company: { select: { id: true, name: true } },
        replies: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/tickets/:id/reply — Body: { message }
async function replyToTicket(req, res, next) {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });

    const reply = await prisma.ticketReply.create({
      data: {
        ticketId: ticket.id,
        senderType: 'ADMIN',
        senderName: 'SuRaksha Support',
        message: message.trim(),
      },
    });

    // Admin ne reply kiya, matlab kaam shuru ho gaya — status auto-update
    if (ticket.status === 'OPEN') {
      await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: 'IN_PROGRESS' } });
    }

    res.status(201).json({ reply });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/tickets/:id — Body: { status }
async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: { status },
    });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAllTickets, getTicket, replyToTicket, updateStatus };
