// =====================================================================
// CHAT SOCKET (WebSocket upgrade)
// Yeh DPO Chat ko true real-time bana deta hai — pehle polling (4-sec
// refresh) thi, ab genuine push-based messaging hai via Socket.io.
//
// AUTH: dono User aur Admin isi socket server se connect hote hain, par
// alag "type" ke saath (auth.type: 'user' | 'admin') — jaisa REST API
// mein alag JWT secrets the, yahan bhi wahi verifyUserToken/verifyAdminToken
// use hote hain, isliye security model consistent rehta hai.
//
// ROOMS: har company ka apna room hai ("company:<id>"). User connect
// hote hi apni company ke room mein auto-join ho jata hai. Admin jab
// DPO Chat mein ek company select karta hai, tab us company ke room
// mein join karta hai ("join-company" event se).
//
// FALLBACK: REST endpoints (dpoChat.controller.js) abhi bhi maujood
// hain — initial history load REST se hoti hai, sirf NEW messages
// real-time ke liye socket use hota hai. Agar socket disconnect ho
// jaye, frontend REST POST pe fallback kar sakta hai.
// =====================================================================
const { Server } = require('socket.io');
const prisma = require('../config/db');
const { verifyUserToken, verifyAdminToken } = require('../utils/jwt');

function attachChatSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: [process.env.USER_PORTAL_URL, process.env.ADMIN_PORTAL_URL],
      credentials: true,
    },
  });

  // ---- Auth middleware: har naya connection yahan se guzarta hai ----
  io.use((socket, next) => {
    const { token, type } = socket.handshake.auth || {};
    if (!token || !type) {
      return next(new Error('Authentication required (token + type missing).'));
    }

    try {
      if (type === 'user') {
        const decoded = verifyUserToken(token);
        socket.data.type = 'user';
        socket.data.userId = decoded.userId;
        socket.data.companyId = decoded.companyId;
      } else if (type === 'admin') {
        const decoded = verifyAdminToken(token);
        socket.data.type = 'admin';
        socket.data.adminId = decoded.adminId;
        socket.data.adminRole = decoded.role;
      } else {
        return next(new Error('Invalid auth type.'));
      }
      next();
    } catch (err) {
      next(new Error('Invalid or expired token.'));
    }
  });

  io.on('connection', (socket) => {
    // User apni khud ki company ke room mein turant join ho jata hai
    if (socket.data.type === 'user') {
      socket.join(`company:${socket.data.companyId}`);
    }

    // Admin ek specific company ka chat khol raha ho to explicitly join karega.
    // Role-gated the same way as the REST DPO chat routes: DPO chat is
    // confidential, so only DPO/SUPER_ADMIN admins may join a company's
    // room — a SUPPORT or SALES admin authenticating successfully is not
    // itself authorization to read every company's privacy conversations.
    socket.on('join-company', (companyId) => {
      if (socket.data.type === 'admin' && companyId && ['DPO', 'SUPER_ADMIN'].includes(socket.data.adminRole)) {
        socket.join(`company:${companyId}`);
      }
    });

    // ---- Naya message bhejna ----
    socket.on('send-message', async ({ companyId, message }) => {
      if (!message || !message.trim()) return;

      try {
        let targetCompanyId, senderType, senderName;

        if (socket.data.type === 'user') {
          targetCompanyId = socket.data.companyId;
          const user = await prisma.user.findUnique({ where: { id: socket.data.userId } });
          senderType = 'USER';
          senderName = user?.name || 'You';
        } else {
          // Same role gate as join-company: sending into a company's DPO
          // chat is restricted to DPO/SUPER_ADMIN admins, independent of
          // whether this socket ever called join-company (a client could
          // otherwise emit send-message directly with an arbitrary
          // companyId without joining first).
          if (!['DPO', 'SUPER_ADMIN'].includes(socket.data.adminRole)) return;
          // Admin ko batana zaroori hai kis company ko message bhej raha hai
          targetCompanyId = companyId;
          senderType = 'DPO';
          senderName = 'SuRaksha DPO Team';
        }

        if (!targetCompanyId) return;

        const chatMessage = await prisma.chatMessage.create({
          data: { companyId: targetCompanyId, senderType, senderName, message: message.trim() },
        });

        // Room mein sabko broadcast karo — User aur Admin dono isi event
        // se real-time update paate hain
        io.to(`company:${targetCompanyId}`).emit('new-message', chatMessage);
      } catch (err) {
        console.error('[ChatSocket] send-message failed:', err.message);
      }
    });
  });

  return io;
}

module.exports = { attachChatSocket };
