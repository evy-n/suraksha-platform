// =====================================================================
// DPO CHAT CONTROLLER (User side)
// "DPO Chat" screen — company apna Data Protection Officer (fractional/
// internal team) se chat kar sakti hai. Yeh POLLING-based chat hai
// (frontend har 4 second mein naye messages check karta hai) — true
// WebSocket nahi, par functionally ek real, working chat hai.
//
// (Socket.io upgrade karna chaho future mein, to bas yeh REST endpoints
// rehne do as fallback/history-load, aur ek WebSocket layer add kar do
// live-push ke liye.)
// =====================================================================
const prisma = require('../../config/db');

// GET /api/user/dpo-chat/messages
async function listMessages(req, res, next) {
  try {
    const messages = await prisma.chatMessage.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'asc' },
      take: 200, // last 200 messages — poori history load karna zaroori nahi
    });
    res.json({ messages });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/dpo-chat/messages — Body: { message }
async function sendMessage(req, res, next) {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });

    const chatMessage = await prisma.chatMessage.create({
      data: {
        companyId: req.user.companyId,
        senderType: 'USER',
        senderName: user?.name || 'You',
        message: message.trim(),
      },
    });

    res.status(201).json({ message: chatMessage });
  } catch (err) {
    next(err);
  }
}

module.exports = { listMessages, sendMessage };
