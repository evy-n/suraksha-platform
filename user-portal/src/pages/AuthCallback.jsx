// =====================================================================
// AUTH CALLBACK PAGE
// Path: /auth/callback
// Google OAuth se login karne ke baad Supabase browser ko yahan wapas
// bhejta hai (redirectTo option, dekho SocialAuthOptions.jsx). Yeh page
// Supabase session read karta hai, hamare backend se sync karta hai,
// aur dashboard ya onboarding pe route kar deta hai.
// =====================================================================
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../api/supabaseClient';
import { syncWithBackend } from '../api/authSync';
import { useAuth } from '../context/AuthContext';

export default function AuthCallback() {
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    async function completeLogin() {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !data.session) {
          throw new Error(sessionError?.message || 'No active Supabase session found.');
        }

        const accessToken = data.session.access_token;
        const result = await syncWithBackend(accessToken);

        if (result.needsOnboarding) {
          // Naya user hai, company details abhi nahi hain — onboarding
          // form pe bhejo, token ko temporarily sessionStorage mein rakho
          sessionStorage.setItem('suraksha_pending_supabase_token', accessToken);
          navigate('/onboarding-setup');
          return;
        }

        login(result.token, result.user);
        navigate('/dashboard');
      } catch (err) {
        setError(err.message || 'Login failed. Please try again.');
      }
    }

    completeLogin();
  }, [navigate, login]);

  return (
    <div className="page-center">
      {error ? (
        <div className="auth-card">
          <h1>⚠️ Login Failed</h1>
          <p className="hint-text">{error}</p>
          <a href="/login" className="btn-primary">Back to Login</a>
        </div>
      ) : (
        <p>Completing login...</p>
      )}
    </div>
  );
}
