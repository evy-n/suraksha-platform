// =====================================================================
// COMPANIES LIST PAGE
// Path: /companies
// Backend call: GET /api/admin/companies
// =====================================================================
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function Companies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient.get('/companies').then((res) => setCompanies(res.data.companies)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>Companies ({companies.length})</h1>
        {loading ? (
          <p>Loading...</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Sector</th>
                <th>Size</th>
                <th>Plan</th>
                <th>Users</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{c.sector}</td>
                  <td>{c.size}</td>
                  <td>{c.subscription?.planType || '—'}</td>
                  <td>{c._count?.users ?? 0}</td>
                  <td><Link to={`/companies/${c.id}`}>View →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
