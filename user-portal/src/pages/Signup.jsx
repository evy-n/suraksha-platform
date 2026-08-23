// =====================================================================
// SIGNUP PAGE
// Path: /signup
// Ab Google/Phone se bhi signup ho sakta hai (Supabase) — naye user ke
// liye company details "/onboarding-setup" page pe collect hoti hain.
// Email/Password legacy form neeche hai, jo ek hi step mein sab leta hai.
// =====================================================================
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import SocialAuthOptions from '../components/SocialAuthOptions';
import { syncWithBackend } from '../api/authSync';
import Logo from '../components/Logo';
import SealMedallion from '../components/SealMedallion';

const SECTORS = [
  { value: 'retail', label: 'Retail / E-commerce' },
  { value: 'healthcare', label: 'Healthcare / Clinic' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'saas', label: 'SaaS / IT Services' },
  { value: 'other', label: 'Other' },
];

export default function Signup() {
  const [form, setForm] = useState({
    name: '', email: '', password: '', phone: '',
    companyName: '', sector: 'retail', size: '1-10',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/signup', form);
      login(res.data.token, res.data.user);
      navigate('/onboarding');
    } catch (err) {
      setError(err.response?.data?.error || 'Signup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePhoneAuthenticated(supabaseAccessToken) {
    setError('');
    try {
      const result = await syncWithBackend(supabaseAccessToken);
      if (result.needsOnboarding) {
        sessionStorage.setItem('suraksha_pending_supabase_token', supabaseAccessToken);
        navigate('/onboarding-setup');
        return;
      }
      login(result.token, result.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Signup failed. Please try again.');
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-seal-accent"><SealMedallion size={92} /></div>
      <div className="auth-card">
        <Logo size={30} withWordmark />
        <p className="subtitle" style={{ marginTop: 10 }}>Create your compliance dashboard</p>

        {error && <div className="error-box">{error}</div>}

        <SocialAuthOptions onAuthenticated={handlePhoneAuthenticated} />

        <div className="auth-divider"><span>or use email</span></div>

        <form onSubmit={handleSubmit}>
          <label>Your Name</label>
          <input value={form.name} onChange={(e) => updateField('name', e.target.value)} required />

          <label>Work Email</label>
          <input type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} required />

          <label>Phone</label>
          <input value={form.phone} onChange={(e) => updateField('phone', e.target.value)} />

          <label>Password</label>
          <input type="password" value={form.password} onChange={(e) => updateField('password', e.target.value)} required minLength={6} />

          <hr />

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

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </div>
    </div>
  );
}
