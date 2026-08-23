// =====================================================================
// ADMIN DASHBOARD PAGE
// Path: /dashboard
// Backend call: GET /api/admin/dashboard/metrics
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function Dashboard() {
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    apiClient.get('/dashboard/metrics').then((res) => setMetrics(res.data));
  }, []);

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>Overview</h1>
        {!metrics ? (
          <p>Loading metrics...</p>
        ) : (
          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-value">{metrics.totalCompanies}</div>
              <div className="metric-label">Total Companies</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{metrics.avgComplianceScore}%</div>
              <div className="metric-label">Avg Compliance Score</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{metrics.pendingDataRequests}</div>
              <div className="metric-label">Pending Data Requests</div>
            </div>
            <div className="metric-card alert">
              <div className="metric-value">{metrics.openBreaches}</div>
              <div className="metric-label">Open Breach Reports</div>
            </div>

            <div className="metric-card wide">
              <div className="metric-label">Plan Breakdown</div>
              {Object.entries(metrics.planBreakdown || {}).map(([plan, count]) => (
                <div key={plan} className="category-row">
                  <span>{plan}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
