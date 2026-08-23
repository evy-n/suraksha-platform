// =====================================================================
// ONBOARDING SETUP PAGE
// Path: /onboarding-setup
// Yeh sirf un naye users ke liye hai jo Google/Phone se pehli baar
// aaye hain — humare paas unka Supabase identity hai, par company
// details nahi. Yeh form woh details leta hai, phir supabase-sync ko
// DOBARA call karta hai (ab companyName ke saath), jo profile create
// karke real app-token deta hai.
// =====================================================================
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { syncWithBackend } from '../api/authSync';
import { useAuth } from '../context/AuthContext';

const SECTORS = [
  { value: 'retail', label: 'Retail / E-commerce' },
  { value: 'healthcare', label: 'Healthcare / Clinic' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'saas', label: 'SaaS / IT Services' },
  { value: 'other', label: 'Other' },
];

export default function OnboardingSetup() {
  const [token, setToken] = useState(null);
  const [form, setForm] = useState({ companyName: '', sector: 'retail', size: '1-10' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    const pending = sessionStorage.getItem('suraksha_pending_supabase_token');
    if (!pending) {
      // Koi pending Supabase login nahi hai — seedha login pe bhej do
      navigate('/login');
      return;
    }
    setToken(pending);
  }, [navigate]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await syncWithBackend(token, form);
      sessionStorage.removeItem('suraksha_pending_supabase_token');
      login(result.token, result.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not complete setup. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>🎉 Almost there!</h1>
        <p className="subtitle">Tell us about your business to finish setting up.</p>

        {error && <div className="error-box">{error}</div>}

        <label>Company Name</label>
        <input value={form.companyName} onChange={(e) => updateField('companyName', e.target.value)} required />

        <label>Sector</label>
        <select value={form.sector} onChange={(e) => updateField('sector', e.target.value)}>
          {SECTORS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>

        <label>Company Size</label>
        <select value={form.size} onChange={(e) => updateField('size', e.target.value)}>
          <option value="1-10">1-10 employees</option>
          <option value="11-50">11-50 employees</option>
          <option value="51-200">51-200 employees</option>
          <option value="200+">200+ employees</option>
        </select>

        <button type="submit" className="btn-primary" disabled={loading || !token}>
          {loading ? 'Setting up...' : 'Complete Setup'}
        </button>
      </form>
    </div>
  );
}
