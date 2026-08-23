// =====================================================================
// ADMIN AUDIT LOGS PAGE
// Path: /audit-logs
// Backend call: GET /api/admin/audit-logs
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient.get('/audit-logs').then((res) => setLogs(res.data.logs)).finally(() => setLoading(false));
  }, []);

  function actionColor(action) {
    if (action.includes('REFUND') || action.includes('REMOVED')) return '#B91C1C';
    if (action.includes('LOGIN')) return '#6B7280';
    return '#4338CA';
  }

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>Audit Logs</h1>
        <p style={{ fontSize: 13, color: '#6B7280' }}>Saare sensitive actions ka record — admin logins, refunds, plan changes, staff removal, breach status changes.</p>

        {loading ? (
          <p>Loading...</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td style={{ color: actionColor(log.action), fontWeight: 600 }}>{log.action}</td>
                  <td>{log.actorType} — {log.actorName}</td>
                  <td>{log.targetType ? `${log.targetType} (${log.targetId?.slice(0, 8)}...)` : '—'}</td>
                  <td>{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
