// =====================================================================
// DATA RIGHTS REQUESTS PAGE
// Path: /data-rights
// Backend calls (yeh backend pehle se bana hua tha, bas yeh UI missing thi):
//   POST  /api/user/data-rights          → naya request log karna
//   GET   /api/user/data-rights          → saare requests dekhna
//   PATCH /api/user/data-rights/:id      → COMPLETED/REJECTED mark karna
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconUserShield } from '../components/icons';

export default function DataRights() {
  const { t } = useLanguage();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [customerEmail, setCustomerEmail] = useState('');
  const [requestType, setRequestType] = useState('DELETE');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadRequests();
  }, []);

  function loadRequests() {
    setLoading(true);
    apiClient.get('/data-rights').then((res) => setRequests(res.data.requests)).finally(() => setLoading(false));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/data-rights', { customerEmail, requestType });
      setCustomerEmail('');
      loadRequests();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id, status) {
    // Optimistic update — UI turant badlo, phir backend confirm kare
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      await apiClient.patch(`/data-rights/${id}`, { status });
    } catch (err) {
      loadRequests(); // agar fail ho jaye, real state se sync kar lo
    }
  }

  const pending = requests.filter((r) => r.status === 'PENDING');
  const resolved = requests.filter((r) => r.status !== 'PENDING');

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconUserShield} title={t('title_data_rights')} description={t('desc_data_rights')} />
        <p className="hint-text">
          Jab koi customer/employee apna data access/delete/correct karwana chahe, yahan log karo aur track karo.
          DPDPA ke under yeh requests time-bound tarike se process hona zaroori hai.
        </p>

        <div className="card">
          <h3>Log a New Request</h3>
          <form onSubmit={handleSubmit}>
            <label>Customer Email</label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              required
              placeholder="customer@example.com"
            />

            <label>Request Type</label>
            <select value={requestType} onChange={(e) => setRequestType(e.target.value)}>
              <option value="DELETE">Delete my data</option>
              <option value="ACCESS">Give me access to my data</option>
              <option value="CORRECTION">Correct my data</option>
            </select>

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Logging...' : 'Log Request'}
            </button>
          </form>
        </div>

        <div className="card">
          <h3>Pending ({pending.length})</h3>
          {loading && <p>Loading...</p>}
          {!loading && pending.length === 0 && <p>No pending requests. 🎉</p>}
          {pending.map((r) => (
            <div key={r.id} className="request-row">
              <div>
                <b>{r.requestType}</b> — {r.customerEmail}
                <div className="hint-text">Logged {new Date(r.createdAt).toLocaleDateString('en-IN')}</div>
              </div>
              <div className="request-actions">
                <button className="btn-primary" onClick={() => updateStatus(r.id, 'COMPLETED')}>Mark Completed</button>
                <button className="btn-secondary" onClick={() => updateStatus(r.id, 'REJECTED')}>Reject</button>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Resolved History ({resolved.length})</h3>
          {resolved.map((r) => (
            <div key={r.id} className="category-row">
              <span>{r.requestType} — {r.customerEmail}</span>
              <span className={r.status === 'COMPLETED' ? 'completed-text' : ''}>{r.status}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
