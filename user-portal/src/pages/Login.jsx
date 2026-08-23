// =====================================================================
// LOGIN PAGE
// Path: /login
// Ab 3 tareeke se login ho sakta hai:
//   - Google (Supabase OAuth)
//   - Phone OTP (Supabase)
//   - Email/Password (legacy, humare apne backend se — demo account isi se)
// =====================================================================
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import SocialAuthOptions from '../components/SocialAuthOptions';
import { syncWithBackend } from '../api/authSync';
import Logo from '../components/Logo';
import SealMedallion from '../components/SealMedallion';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/login', { email, password });
      login(res.data.token, res.data.user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Phone OTP verify hone ke baad yeh call hota hai (Google apna alag
  // /auth/callback redirect flow use karta hai)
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
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-seal-accent"><SealMedallion size={92} /></div>
      <div className="auth-card">
        <Logo size={30} withWordmark />
        <p className="subtitle" style={{ marginTop: 10 }}>Login to your compliance dashboard</p>

        {error && <div className="error-box">{error}</div>}

        <SocialAuthOptions onAuthenticated={handlePhoneAuthenticated} />

        <div className="auth-divider"><span>or use email</span></div>

        <form onSubmit={handleSubmit}>
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="auth-switch">
          New here? <Link to="/signup">Create an account</Link>
        </p>

        <p className="demo-hint">
          Demo login: owner@demotextiles.com / Demo@123
        </p>
      </div>
    </div>
  );
}
