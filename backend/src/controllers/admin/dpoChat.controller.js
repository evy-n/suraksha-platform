// =====================================================================
// DPO CHAT CONTROLLER (Admin side)
// Admin/DPO team member yahan se dekh sakta hai ki kaunsi companies ne
// messages bheje hain, aur reply kar sakta hai.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/admin/dpo-chat/inbox — har company ka latest message + unread-ish summary
async function getInbox(req, res, next) {
  try {
    const companies = await prisma.company.findMany({
      include: {
        chatMessages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const inbox = companies
      .filter((c) => c.chatMessages.length > 0)
      .map((c) => ({
        companyId: c.id,
        companyName: c.name,
        lastMessage: c.chatMessages[0],
      }))
      .sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt));

    res.json({ inbox });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/dpo-chat/:companyId/messages
async function listMessages(req, res, next) {
  try {
    const messages = await prisma.chatMessage.findMany({
      where: { companyId: req.params.companyId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    res.json({ messages });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/dpo-chat/:companyId/messages — Body: { message }
async function sendMessage(req, res, next) {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const chatMessage = await prisma.chatMessage.create({
      data: {
        companyId: req.params.companyId,
        senderType: 'DPO',
        senderName: req.admin.role === 'SUPER_ADMIN' ? 'SuRaksha DPO Team' : 'SuRaksha Support',
        message: message.trim(),
      },
    });

    res.status(201).json({ message: chatMessage });
  } catch (err) {
    next(err);
  }
}

module.exports = { getInbox, listMessages, sendMessage };
