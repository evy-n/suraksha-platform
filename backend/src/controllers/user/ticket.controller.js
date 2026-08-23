// =====================================================================
// SUPPORT TICKET CONTROLLER (User side)
// "Support Tickets" screen — company create karti hai ek ticket
// (subject + first message), phir thread mein reply karti rehti hai.
// Admin side isi thread ko dekh ke reply karta hai (admin/ticket.controller.js).
// =====================================================================
const prisma = require('../../config/db');

// POST /api/user/tickets — Body: { subject, message, priority }
async function createTicket(req, res, next) {
  try {
    const { subject, message, priority } = req.body;
    if (!subject || !message) {
      return res.status(400).json({ error: 'subject and message are required.' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });

    const ticket = await prisma.supportTicket.create({
      data: {
        companyId: req.user.companyId,
        subject,
        priority: priority || 'MEDIUM',
        replies: {
          create: {
            senderType: 'USER',
            senderName: user?.name || 'You',
            message,
          },
        },
      },
      include: { replies: true },
    });

    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/tickets
async function listTickets(req, res, next) {
  try {
    const tickets = await prisma.supportTicket.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      include: { replies: { orderBy: { createdAt: 'desc' }, take: 1 } }, // preview: last reply
    });
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/tickets/:id — full thread
async function getTicket(req, res, next) {
  try {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      include: { replies: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket || ticket.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/tickets/:id/reply — Body: { message }
async function replyToTicket(req, res, next) {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket || ticket.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });

    const reply = await prisma.ticketReply.create({
      data: {
        ticketId: ticket.id,
        senderType: 'USER',
        senderName: user?.name || 'You',
        message: message.trim(),
      },
    });

    // Agar ticket resolved tha aur customer ne dobara message kiya,
    // wapas OPEN kar do — reasonable default behavior
    if (ticket.status === 'RESOLVED') {
      await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: 'OPEN' } });
    }

    res.status(201).json({ reply });
  } catch (err) {
    next(err);
  }
}

module.exports = { createTicket, listTickets, getTicket, replyToTicket };
