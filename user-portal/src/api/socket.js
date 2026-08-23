// =====================================================================
// SOCKET CLIENT (User Portal)
// Ek chhota factory function jo authenticated Socket.io connection
// banata hai. DPOChat.jsx isko use karta hai real-time messaging ke liye.
// =====================================================================
import { io } from 'socket.io-client';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function createUserSocket() {
  const token = localStorage.getItem('suraksha_user_token');
  return io(BASE_URL, {
    auth: { token, type: 'user' },
    autoConnect: true,
    reconnection: true,
  });
}
