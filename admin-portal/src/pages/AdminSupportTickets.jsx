// =====================================================================
// ADMIN SUPPORT TICKETS PAGE
// Path: /support-tickets
// Backend calls:
//   GET   /api/admin/tickets?status=
//   GET   /api/admin/tickets/:id
//   POST  /api/admin/tickets/:id/reply
//   PATCH /api/admin/tickets/:id
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function AdminSupportTickets() {
  const [tickets, setTickets] = useState([]);
  const [filter, setFilter] = useState('');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    loadTickets();
  }, [filter]);

  function loadTickets() {
    apiClient.get(`/tickets${filter ? `?status=${filter}` : ''}`).then((res) => setTickets(res.data.tickets));
  }

  function openTicket(id) {
    apiClient.get(`/tickets/${id}`).then((res) => setSelectedTicket(res.data.ticket));
  }

  async function handleReply(e) {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicket) return;
    setReplying(true);
    try {
      await apiClient.post(`/tickets/${selectedTicket.id}/reply`, { message: replyText });
      setReplyText('');
      openTicket(selectedTicket.id);
      loadTickets();
    } finally {
      setReplying(false);
    }
  }

  async function handleStatusChange(status) {
    await apiClient.patch(`/tickets/${selectedTicket.id}`, { status });
    openTicket(selectedTicket.id);
    loadTickets();
  }

  if (selectedTicket) {
    return (
      <div className="admin-layout">
        <Sidebar />
        <div className="admin-content">
          <button className="btn-secondary" onClick={() => setSelectedTicket(null)}>← Back to Tickets</button>
          <h1>{selectedTicket.subject} — {selectedTicket.company?.name}</h1>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {['OPEN', 'IN_PROGRESS', 'RESOLVED'].map((s) => (
              <button key={s} className={s === selectedTicket.status ? 'btn-primary' : 'btn-secondary'} style={{ width: 'auto' }} onClick={() => handleStatusChange(s)}>
                {s}
              </button>
            ))}
          </div>
          <div className="chat-window">
            <div className="chat-messages">
              {selectedTicket.replies.map((r) => (
                <div key={r.id} className={`chat-bubble ${r.senderType === 'ADMIN' ? 'chat-bubble-dpo' : 'chat-bubble-user'}`}>
                  <div>{r.message}</div>
                  <div className="chat-bubble-meta">{r.senderName} · {new Date(r.createdAt).toLocaleString('en-IN')}</div>
                </div>
              ))}
            </div>
            <form className="chat-input-row" onSubmit={handleReply}>
              <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Reply to customer..." />
              <button type="submit" disabled={replying}>Send</button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>Support Tickets</h1>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {['', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map((s) => (
            <button key={s || 'all'} className={filter === s ? 'btn-primary' : 'btn-secondary'} style={{ width: 'auto' }} onClick={() => setFilter(s)}>
              {s || 'All'}
            </button>
          ))}
        </div>

        <table className="admin-table">
          <thead>
            <tr><th>Company</th><th>Subject</th><th>Priority</th><th>Status</th><th>Updated</th></tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => openTicket(t.id)}>
                <td>{t.company?.name}</td>
                <td>{t.subject}</td>
                <td>{t.priority}</td>
                <td className={t.status === 'RESOLVED' ? 'status-done' : 'status-pending'}>{t.status}</td>
                <td>{t.replies[0] ? new Date(t.replies[0].createdAt).toLocaleDateString('en-IN') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
