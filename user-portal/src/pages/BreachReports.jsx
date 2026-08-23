// =====================================================================
// BREACH RESPONSE CENTER PAGE
// Path: /breach-reports
// Backend calls:
//   POST  /api/user/breach          → naya incident report karna
//   GET   /api/user/breach          → saare reports (with 72-hr deadline info)
//   PATCH /api/user/breach/:id      → status update (REPORTED_TO_BOARD / RESOLVED)
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconAlertTriangle } from '../components/icons';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function BreachReports() {
  const { t } = useLanguage();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('MEDIUM');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadReports();
  }, []);

  function loadReports() {
    setLoading(true);
    apiClient.get('/breach').then((res) => setReports(res.data.reports)).finally(() => setLoading(false));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/breach', { description, severity });
      setDescription('');
      loadReports();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id, status) {
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      await apiClient.patch(`/breach/${id}`, { status });
    } catch (err) {
      loadReports();
    }
  }

  function severityColor(sev) {
    if (sev === 'CRITICAL') return '#B91C1C';
    if (sev === 'HIGH') return '#DC2626';
    if (sev === 'MEDIUM') return '#D97706';
    return '#6B7280';
  }

  const open = reports.filter((r) => r.status === 'OPEN');
  const inProgress = reports.filter((r) => r.status === 'REPORTED_TO_BOARD');
  const resolved = reports.filter((r) => r.status === 'RESOLVED');

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconAlertTriangle} title={t('title_breach')} description={t('desc_breach')} />
        <p className="hint-text">
          DPDPA ke under, Data Protection Board ko security incident ke <b>72 ghanton ke andar</b> report
          karna mandatory hai. Har report ke saath live countdown neeche dikhta hai.
        </p>

        <div className="card">
          <h3>Report a New Incident</h3>
          <form onSubmit={handleSubmit}>
            <label>What happened?</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              required
              placeholder="e.g. Unauthorized access detected on customer database"
            />

            <label>Severity</label>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Reporting...' : '🚨 Report Incident'}
            </button>
          </form>
        </div>

        <div className="card alert-card" style={{ gridColumn: 'unset' }}>
          <h3>🔴 Open — Action Needed ({open.length})</h3>
          {!loading && open.length === 0 && <p>No open incidents. 🎉</p>}
          {open.map((r) => (
            <div key={r.id} className="breach-row">
              <div>
                <span className="severity-badge" style={{ background: severityColor(r.severity) }}>{r.severity}</span>
                <span style={{ marginLeft: 10 }}>{r.description}</span>
                <div className={r.isOverdue ? 'deadline-overdue' : 'deadline-text'}>
                  {r.isOverdue
                    ? `⚠️ OVERDUE — should have been reported to the Board by now`
                    : `⏰ ${r.hoursRemainingToReport} hours left to report to Data Protection Board`}
                </div>
              </div>
              <div className="request-actions">
                <button className="btn-primary" onClick={() => updateStatus(r.id, 'REPORTED_TO_BOARD')}>Mark Reported to Board</button>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>🟡 Reported — Being Resolved ({inProgress.length})</h3>
          {inProgress.map((r) => (
            <div key={r.id} className="breach-row">
              <div>
                <span className="severity-badge" style={{ background: severityColor(r.severity) }}>{r.severity}</span>
                <span style={{ marginLeft: 10 }}>{r.description}</span>
              </div>
              <button className="btn-secondary" onClick={() => updateStatus(r.id, 'RESOLVED')}>Mark Resolved</button>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>✅ Resolved History ({resolved.length})</h3>
          {resolved.map((r) => (
            <div key={r.id} className="category-row">
              <span>{r.description}</span>
              <span className="completed-text">{r.severity}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
