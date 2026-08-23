// =====================================================================
// COMPANY DETAIL PAGE
// Path: /companies/:id
// Backend call: GET /api/admin/companies/:id
// =====================================================================
import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function CompanyDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    apiClient.get(`/companies/${id}`).then((res) => setData(res.data));
  }, [id]);

  if (!data) {
    return (
      <div className="admin-layout">
        <Sidebar />
        <div className="admin-content"><p>Loading...</p></div>
      </div>
    );
  }

  const { company, scorePercent } = data;

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <Link to="/companies">← Back to Companies</Link>
        <h1>{company.name}</h1>
        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-value">{scorePercent}%</div>
            <div className="metric-label">Compliance Score</div>
          </div>
          <div className="metric-card">
            <div className="metric-value">{company.users.length}</div>
            <div className="metric-label">Team Members</div>
          </div>
          <div className="metric-card">
            <div className="metric-value">{company.documents.length}</div>
            <div className="metric-label">Documents Generated</div>
          </div>
          <div className="metric-card">
            <div className="metric-value">{company.dataRequests.length}</div>
            <div className="metric-label">Data Rights Requests</div>
          </div>
        </div>

        <div className="card">
          <h3>Checklist Status</h3>
          {company.checklist.map((item) => (
            <div key={item.id} className="category-row">
              <span>{item.title}</span>
              <span className={item.status === 'COMPLETED' ? 'status-done' : 'status-pending'}>
                {item.status}
              </span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Breach Reports ({company.breaches.length})</h3>
          {company.breaches.length === 0 && <p>No breach reports.</p>}
          {company.breaches.map((b) => (
            <div key={b.id} className="category-row">
              <span>{b.description}</span>
              <span className={b.status === 'OPEN' ? 'status-pending' : 'status-done'}>{b.severity} — {b.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
