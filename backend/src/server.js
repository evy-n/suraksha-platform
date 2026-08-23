// =====================================================================
// SERVER ENTRY POINT
// Yeh sabse pehli file hai jo run hoti hai ("npm run dev" isी ko call
// karta hai). Iska kaam: app.js se poori Express app import karo, ek
// HTTP server banao (Socket.io attach karne ke liye "app.listen" ke
// bajaye "http.createServer" chahiye), aur scheduler start karo.
// =====================================================================
require('dotenv').config();
const http = require('http');
const { validateEnv } = require('./utils/validateEnv');

validateEnv();

const app = require('./app');
const prisma = require('./config/db');
const { startScheduler } = require('./jobs/scheduler');
const { attachChatSocket } = require('./sockets/chatSocket');

const PORT = process.env.PORT || 4000;

// Express app ko ek raw HTTP server mein wrap karte hain — isse Socket.io
// aur Express dono ek hi port pe saath-saath chal sakte hain
const httpServer = http.createServer(app);

// WebSocket (real-time DPO chat + naye security alerts) attach karo —
// attachChatSocket ab "io" return karta hai taaki scheduler bhi use kar sake
const io = attachChatSocket(httpServer);

httpServer.listen(PORT, () => {
  console.log(`\n🛡️  SuRaksha backend running on http://localhost:${PORT}`);
  console.log(`   User API:   http://localhost:${PORT}/api/user/*`);
  console.log(`   Admin API:  http://localhost:${PORT}/api/admin/*`);
  console.log(`   Health:     http://localhost:${PORT}/api/public/health  (liveness — "is the process up")`);
  console.log(`   Ready:      http://localhost:${PORT}/api/public/ready   (readiness — "can it actually serve requests, e.g. DB reachable")`);
  console.log(`   WebSocket:  ws://localhost:${PORT} (DPO Chat + live security alerts)\n`);

  // Automated scanning scheduler — sirf tab start hota hai jab explicitly
  // enable kiya jaye (.env mein ENABLE_SCHEDULER=true). "io" pass karte hain
  // taaki scheduler live alerts bhi bhej sake, sirf email/scheduled nahi.
  if (process.env.ENABLE_SCHEDULER === 'true') {
    startScheduler(io);
  } else {
    console.log('[Scheduler] Disabled (set ENABLE_SCHEDULER=true in .env to enable automated scanning).\n');
  }
});

// =====================================================================
// GRACEFUL SHUTDOWN (Phase 19)
// Without this, a deploy/restart (SIGTERM from your process manager,
// or SIGINT from Ctrl+C) kills the process mid-request — an in-flight
// database write, webhook processing, or file upload could be cut off
// partway. This lets in-flight work finish (up to a timeout), stops
// accepting NEW connections immediately, and closes the Prisma
// connection cleanly before actually exiting.
// =====================================================================
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return; // ignore a second SIGTERM while already shutting down
  shuttingDown = true;
  console.log(`\n[Shutdown] Received ${signal} — closing gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('[Shutdown] Graceful shutdown timed out after 10s — forcing exit.');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  httpServer.close(async (err) => {
    if (err) console.error('[Shutdown] Error closing HTTP server:', err.message);
    try {
      await prisma.$disconnect();
    } catch (e) {
      console.error('[Shutdown] Error disconnecting Prisma:', e.message);
    }
    clearTimeout(forceExitTimer);
    console.log('[Shutdown] Closed cleanly.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
