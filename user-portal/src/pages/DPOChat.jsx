// =====================================================================
// DPO CHAT PAGE — v2 (WebSocket upgrade)
// Path: /dpo-chat
//
// Ab REAL-TIME hai (Socket.io) — pehle 4-second polling thi.
//   - Initial history: REST GET /api/user/dpo-chat/messages
//   - New messages: Socket.io 'new-message' event (turant milta hai)
//   - Sending: pehle socket se try karta hai; agar socket disconnected
//     hai, REST POST pe fallback karta hai (isliye chat kabhi bhi
//     "totally broken" nahi hoti, chahe WebSocket fail ho jaye)
// =====================================================================
import React, { useEffect, useRef, useState } from 'react';
import apiClient from '../api/client';
import { createUserSocket } from '../api/socket';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconChat } from '../components/icons';

export default function DPOChat() {
  const { t } = useLanguage();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const chatEndRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    // Initial history REST se load karo
    apiClient.get('/dpo-chat/messages').then((res) => setMessages(res.data.messages));

    // Socket connect karo real-time updates ke liye
    const socket = createUserSocket();
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('new-message', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim()) return;
    setSending(true);
    const textToSend = input;
    setInput('');

    try {
      if (socketRef.current?.connected) {
        // Real-time path — server 'new-message' event se sabko (khud
        // sameet) broadcast karega, isliye yahan manually state update
        // nahi karni
        socketRef.current.emit('send-message', { message: textToSend });
      } else {
        // Fallback: socket disconnected hai, REST se bhejo
        const res = await apiClient.post('/dpo-chat/messages', { message: textToSend });
        setMessages((prev) => [...prev, res.data.message]);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconChat} title={t('title_dpo_chat')} description={t('desc_dpo_chat')} />
        <p className="hint-text">
          {connected ? '● Live — connected' : '○ Connecting...'}
        </p>

        <div className="chat-window">
          <div className="chat-messages">
            {messages.length === 0 && <p className="hint-text">No messages yet. Say hello! 👋</p>}
            {messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.senderType === 'USER' ? 'chat-bubble-user' : 'chat-bubble-dpo'}`}>
                <div>{m.message}</div>
                <div className="chat-bubble-meta">{m.senderName} · {new Date(m.createdAt).toLocaleTimeString('en-IN')}</div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <form className="chat-input-row" onSubmit={handleSend}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message..."
            />
            <button type="submit" disabled={sending}>Send</button>
          </form>
        </div>
      </div>
    </>
  );
}
