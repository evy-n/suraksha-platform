// =====================================================================
// ADMIN LOGIN PAGE
// Path: /login
// Backend call: POST /api/admin/auth/login
// Notice: koi "signup" link nahi hai yahan — admin accounts sirf
// seed script/Super Admin ke through banti hain, self-signup nahi hai.
// =====================================================================
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { useAdminAuth } from '../context/AdminAuthContext';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAdminAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiClient.post('/auth/login', { email, password });
      login(res.data.token, res.data.admin);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>🛡️ SuRaksha Admin</h1>
        <p className="subtitle">Internal team access only</p>

        {error && <div className="error-box">{error}</div>}

        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Logging in...' : 'Login'}
        </button>

        <p className="demo-hint">Demo login: admin@suraksha.app / Admin@123</p>
      </form>
    </div>
  );
}
