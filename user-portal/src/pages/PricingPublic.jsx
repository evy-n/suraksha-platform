// =====================================================================
// PUBLIC PRICING PAGE
// Path: /pricing
// =====================================================================
import React from 'react';
import { Link } from 'react-router-dom';
import PublicNavbar from '../components/PublicNavbar';

const PLANS = [
  {
    name: 'Starter',
    price: '₹999',
    period: '/month',
    features: ['DPDPA Compliance Checklist', 'Privacy Policy Generator', 'Consent Widget (1 site)', 'Email Support'],
  },
  {
    name: 'Growth',
    price: '₹30,000',
    period: '/month',
    features: ['Everything in Starter', 'Security Scanner (unlimited scans)', 'Breach Response Center', 'DPO Chat Support', 'Data Mapping Dashboard'],
    highlight: true,
  },
  {
    name: 'Full MSSP',
    price: '₹1,50,000',
    period: '/month',
    features: ['Everything in Growth', '24/7 Monitoring', 'Dedicated DPO', 'Priority Incident Response', 'Custom Compliance Reports'],
  },
];

export default function PricingPublic() {
  return (
    <>
      <PublicNavbar />
      <div className="page-container">
        <h1 style={{ textAlign: 'center' }}>Simple, Transparent Pricing</h1>
        <p style={{ textAlign: 'center', color: '#6B7280' }}>Bade consultants se 10x sasta, bina kisi hidden cost ke.</p>

        <div className="pricing-grid">
          {PLANS.map((plan) => (
            <div key={plan.name} className={`pricing-card ${plan.highlight ? 'pricing-highlight' : ''}`}>
              <h3>{plan.name}</h3>
              <div className="pricing-amount">{plan.price}<span>{plan.period}</span></div>
              <ul>
                {plan.features.map((f) => <li key={f}>✅ {f}</li>)}
              </ul>
              <Link to="/signup" className="btn-primary">Get Started</Link>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
