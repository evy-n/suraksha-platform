// =====================================================================
// ADMIN DPO CHAT PAGE — v2 (WebSocket upgrade)
// Path: /dpo-chat
//
// Inbox abhi bhi REST polling se refresh hota hai (har 4 sec — yeh
// lightweight hai, chhota data hai), par ACTUAL CHAT ab real-time
// Socket.io se hai.
// =====================================================================
import React, { useEffect, useRef, useState } from 'react';
import apiClient from '../api/client';
import { createAdminSocket } from '../api/socket';
import Sidebar from '../components/Sidebar';

const INBOX_POLL_MS = 4000;

export default function DPOChat() {
  const [inbox, setInbox] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const chatEndRef = useRef(null);
  const socketRef = useRef(null);

  // ---- Socket setup: ek hi baar, poori component life mein ----
  useEffect(() => {
    const socket = createAdminSocket();
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    return () => socket.disconnect();
  }, []);

  // ---- Company-specific message listener (selectedCompanyId badalne pe re-bind hota hai) ----
  useEffect(() => {
    if (!socketRef.current) return;

    function handleNewMessage(msg) {
      if (msg.companyId === selectedCompanyId) {
        setMessages((prev) => [...prev, msg]);
      } else {
        loadInbox(); // kisi aur company ka naya message aaya — inbox preview refresh karo
      }
    }

    socketRef.current.on('new-message', handleNewMessage);
    return () => socketRef.current?.off('new-message', handleNewMessage);
  }, [selectedCompanyId]);

  useEffect(() => {
    loadInbox();
    const interval = setInterval(loadInbox, INBOX_POLL_MS);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedCompanyId) return;
    apiClient.get(`/dpo-chat/${selectedCompanyId}/messages`).then((res) => setMessages(res.data.messages));
    socketRef.current?.emit('join-company', selectedCompanyId);
  }, [selectedCompanyId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function loadInbox() {
    apiClient.get('/dpo-chat/inbox').then((res) => setInbox(res.data.inbox));
  }

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim() || !selectedCompanyId) return;
    setSending(true);
    const textToSend = input;
    setInput('');

    try {
      if (socketRef.current?.connected) {
        socketRef.current.emit('send-message', { companyId: selectedCompanyId, message: textToSend });
      } else {
        const res = await apiClient.post(`/dpo-chat/${selectedCompanyId}/messages`, { message: textToSend });
        setMessages((prev) => [...prev, res.data.message]);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>
          DPO Chat Inbox{' '}
          <span style={{ fontSize: 12, color: connected ? '#16A34A' : '#D97706' }}>
            {connected ? '● Live' : '○ Connecting...'}
          </span>
        </h1>
        <div style={{ display: 'flex', gap: 20 }}>
          <div className="card" style={{ width: 260, flexShrink: 0 }}>
            <h3>Companies</h3>
            {inbox.length === 0 && <p style={{ fontSize: 13, color: '#6B7280' }}>No conversations yet.</p>}
            {inbox.map((item) => (
              <div
                key={item.companyId}
                onClick={() => setSelectedCompanyId(item.companyId)}
                style={{
                  padding: '10px 8px',
                  cursor: 'pointer',
                  borderRadius: 6,
                  background: selectedCompanyId === item.companyId ? '#EEF2FF' : 'transparent',
                  marginBottom: 4,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 14 }}>{item.companyName}</div>
                <div style={{ fontSize: 12, color: '#6B7280' }}>{item.lastMessage.message.slice(0, 30)}...</div>
              </div>
            ))}
          </div>

          <div className="card" style={{ flex: 1, padding: 0 }}>
            {!selectedCompanyId ? (
              <p style={{ padding: 24 }}>Select a company from the inbox to view the chat.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', height: 480 }}>
                <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        maxWidth: '70%',
                        alignSelf: m.senderType === 'DPO' ? 'flex-end' : 'flex-start',
                        background: m.senderType === 'DPO' ? '#111827' : '#F3F4F6',
                        color: m.senderType === 'DPO' ? 'white' : '#111827',
                        padding: '10px 14px',
                        borderRadius: 12,
                        fontSize: 14,
                      }}
                    >
                      <div>{m.message}</div>
                      <div style={{ fontSize: 10, opacity: 0.7, marginTop: 4 }}>
                        {m.senderName} · {new Date(m.createdAt).toLocaleTimeString('en-IN')}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
                <form onSubmit={handleSend} style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid #E5E7EB' }}>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Reply as DPO..."
                    style={{ flex: 1, padding: 10, border: '1px solid #D1D5DB', borderRadius: 6 }}
                  />
                  <button type="submit" disabled={sending} className="btn-primary" style={{ width: 'auto' }}>Send</button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
