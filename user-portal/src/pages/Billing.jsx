// =====================================================================
// BILLING PAGE
// Path: /billing
// Backend calls:
//   POST /api/user/billing/create-order  → real Razorpay order
//   POST /api/user/billing/verify        → signature verify + plan upgrade
//   GET  /api/user/billing/invoices      → payment history
//
// NOTE: Razorpay Checkout widget (window.Razorpay) index.html mein
// <script> tag se load hota hai. Bina RAZORPAY_KEY_ID/SECRET .env mein
// configure kiye, backend "create-order" call fail hoga (yeh expected
// hai — real keys ke bina real payment nahi ho sakta).
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconCreditCard } from '../components/icons';
import { useAuth } from '../context/AuthContext';

const PLANS = [
  { type: 'STARTER', name: 'Starter', price: '₹999/month' },
  { type: 'GROWTH', name: 'Growth', price: '₹30,000/month' },
  { type: 'FULL_MSSP', name: 'Full MSSP', price: '₹1,50,000/month' },
];

export default function Billing() {
  const { t } = useLanguage();
  const [invoices, setInvoices] = useState([]);
  const [processingPlan, setProcessingPlan] = useState(null);
  const [error, setError] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    loadInvoices();
  }, []);

  function loadInvoices() {
    apiClient.get('/billing/invoices').then((res) => setInvoices(res.data.payments));
  }

  async function handleUpgrade(planType) {
    setError('');
    setProcessingPlan(planType);
    try {
      const res = await apiClient.post('/billing/create-order', { planType });
      const { orderId, amount, currency, keyId } = res.data;

      if (!window.Razorpay) {
        setError('Razorpay checkout script did not load. Check your internet connection.');
        setProcessingPlan(null);
        return;
      }

      const razorpay = new window.Razorpay({
        key: keyId,
        amount,
        currency,
        order_id: orderId,
        name: 'SuRaksha',
        description: `${planType} Plan Subscription`,
        prefill: { email: user?.email },
        theme: { color: '#4F46E5' },
        handler: async function (response) {
          try {
            await apiClient.post('/billing/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            loadInvoices();
            alert('Payment successful! Your plan has been upgraded.');
          } catch (err) {
            setError('Payment verification failed: ' + (err.response?.data?.error || err.message));
          }
        },
        modal: {
          ondismiss: () => setProcessingPlan(null),
        },
      });

      razorpay.open();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not start checkout. Razorpay keys may not be configured yet.');
    } finally {
      setProcessingPlan(null);
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconCreditCard} title={t('title_billing')} description={t('desc_billing')} />

        {error && <div className="error-box">{error}</div>}

        <div className="pricing-grid">
          {PLANS.map((plan) => (
            <div key={plan.type} className="pricing-card">
              <h3>{plan.name}</h3>
              <div className="pricing-amount">{plan.price}</div>
              <button
                className="btn-primary"
                onClick={() => handleUpgrade(plan.type)}
                disabled={processingPlan === plan.type}
              >
                {processingPlan === plan.type ? 'Opening checkout...' : `Upgrade to ${plan.name}`}
              </button>
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Payment History</h3>
          {invoices.length === 0 && <p>No payments yet.</p>}
          {invoices.map((p) => (
            <div key={p.id} className="category-row">
              <span>{p.planType} — ₹{(p.amount / 100).toLocaleString('en-IN')}</span>
              <span className={p.status === 'PAID' ? 'status-done' : 'status-pending'}>{p.status}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
