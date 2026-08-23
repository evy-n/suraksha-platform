// =====================================================================
// SUPPORT TICKETS PAGE (User side)
// Path: /support
// Backend calls:
//   GET  /api/user/tickets
//   POST /api/user/tickets
//   GET  /api/user/tickets/:id
//   POST /api/user/tickets/:id/reply
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconHeadset } from '../components/icons';

export default function SupportTickets() {
  const { t } = useLanguage();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [creating, setCreating] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  useEffect(() => {
    loadTickets();
  }, []);

  function loadTickets() {
    setLoading(true);
    apiClient.get('/tickets').then((res) => setTickets(res.data.tickets)).finally(() => setLoading(false));
  }

  function openTicket(id) {
    apiClient.get(`/tickets/${id}`).then((res) => setSelectedTicket(res.data.ticket));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiClient.post('/tickets', { subject, message, priority });
      setSubject('');
      setMessage('');
      loadTickets();
    } finally {
      setCreating(false);
    }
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

  if (selectedTicket) {
    return (
      <>
        <Navbar />
        <div className="page-container">
          <button className="btn-secondary" onClick={() => setSelectedTicket(null)}>← Back to Tickets</button>
          <h1>{selectedTicket.subject}</h1>
          <div className="chat-window">
            <div className="chat-messages">
              {selectedTicket.replies.map((r) => (
                <div key={r.id} className={`chat-bubble ${r.senderType === 'USER' ? 'chat-bubble-user' : 'chat-bubble-dpo'}`}>
                  <div>{r.message}</div>
                  <div className="chat-bubble-meta">{r.senderName} · {new Date(r.createdAt).toLocaleString('en-IN')}</div>
                </div>
              ))}
            </div>
            <form className="chat-input-row" onSubmit={handleReply}>
              <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Type a reply..." />
              <button type="submit" disabled={replying}>Send</button>
            </form>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconHeadset} title={t('title_support')} description={t('desc_support')} />

        <div className="card">
          <h3>Raise a New Ticket</h3>
          <form onSubmit={handleCreate}>
            <label>Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} required />

            <label>Message</label>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} required />

            <label>Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>

            <button type="submit" className="btn-primary" disabled={creating}>
              {creating ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        </div>

        <div className="card">
          <h3>Your Tickets ({tickets.length})</h3>
          {loading && <p>Loading...</p>}
          {!loading && tickets.length === 0 && <p>No tickets yet.</p>}
          {tickets.map((t) => (
            <div key={t.id} className="request-row" style={{ cursor: 'pointer' }} onClick={() => openTicket(t.id)}>
              <div>
                <b>{t.subject}</b>
                <div className="hint-text">{t.replies[0]?.message.slice(0, 50)}...</div>
              </div>
              <span className={t.status === 'RESOLVED' ? 'status-done' : 'status-pending'}>{t.status}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
