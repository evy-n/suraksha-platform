// =====================================================================
// SOCKET CLIENT (Admin Portal)
// User Portal ke socket.js jaisa hi pattern, par admin token aur
// type:'admin' ke saath — backend isse alag treat karta hai (dekho
// backend/src/sockets/chatSocket.js).
// =====================================================================
import { io } from 'socket.io-client';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function createAdminSocket() {
  const token = localStorage.getItem('suraksha_admin_token');
  return io(BASE_URL, {
    auth: { token, type: 'admin' },
    autoConnect: true,
    reconnection: true,
  });
}
