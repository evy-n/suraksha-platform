// =====================================================================
// ADMIN BILLING PAGE
// Path: /billing
// Backend calls:
//   GET  /api/admin/billing/payments
//   POST /api/admin/billing/:paymentId/refund
//   POST /api/admin/billing/:companyId/change-plan
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Sidebar from '../components/Sidebar';

export default function AdminBilling() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioningId, setActioningId] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadPayments();
  }, []);

  function loadPayments() {
    setLoading(true);
    apiClient.get('/billing/payments').then((res) => setPayments(res.data.payments)).finally(() => setLoading(false));
  }

  async function handleRefund(paymentId) {
    if (!window.confirm('Issue a refund for this payment? This calls the real Razorpay refund API.')) return;
    setActioningId(paymentId);
    setMessage('');
    try {
      await apiClient.post(`/billing/${paymentId}/refund`);
      setMessage('✅ Refund issued.');
      loadPayments();
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Refund failed — likely no real Razorpay keys configured.'));
    } finally {
      setActioningId(null);
    }
  }

  async function handleChangePlan(companyId, currentPlan) {
    const newPlan = window.prompt('Enter new plan (STARTER / GROWTH / FULL_MSSP):', currentPlan);
    if (!newPlan) return;
    setActioningId(companyId);
    try {
      await apiClient.post(`/billing/${companyId}/change-plan`, { planType: newPlan.toUpperCase() });
      setMessage('✅ Plan updated.');
      loadPayments();
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Could not change plan.'));
    } finally {
      setActioningId(null);
    }
  }

  return (
    <div className="admin-layout">
      <Sidebar />
      <div className="admin-content">
        <h1>Billing & Refunds</h1>
        {message && <div className="card" style={{ background: '#F0FDF4' }}>{message}</div>}

        {loading ? (
          <p>Loading...</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>{p.company?.name}</td>
                  <td>{p.planType}</td>
                  <td>₹{(p.amount / 100).toLocaleString('en-IN')}</td>
                  <td className={p.status === 'PAID' ? 'status-done' : p.status === 'REFUNDED' ? 'status-pending' : ''}>{p.status}</td>
                  <td>{new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
                  <td style={{ display: 'flex', gap: 8 }}>
                    {p.status === 'PAID' && (
                      <button className="btn-secondary" disabled={actioningId === p.id} onClick={() => handleRefund(p.id)}>
                        Refund
                      </button>
                    )}
                    <button className="btn-secondary" disabled={actioningId === p.company?.id} onClick={() => handleChangePlan(p.company?.id, p.planType)}>
                      Change Plan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
