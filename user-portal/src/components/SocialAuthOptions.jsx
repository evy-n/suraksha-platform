// =====================================================================
// SOCIAL AUTH OPTIONS
// Reusable component — Login.jsx aur Signup.jsx dono isko embed karte
// hain. Do options deta hai:
//   1. "Continue with Google" — Supabase OAuth redirect (browser away
//      aur wapas /auth/callback pe aata hai, wahan flow complete hota hai)
//   2. "Continue with Phone" — inline OTP flow (number daalo → SMS code
//      aayega → verify karo), sab isی component ke andar hota hai
//
// Google ke liye onAuthenticated() yahan call NAHI hota (kyunki page
// redirect ho jata hai) — us case mein AuthCallback.jsx flow complete
// karta hai. Phone ke liye onAuthenticated(accessToken) yahi se call hota hai.
// =====================================================================
import React, { useState } from 'react';
import { supabase } from '../api/supabaseClient';

export default function SocialAuthOptions({ onAuthenticated }) {
  const [mode, setMode] = useState('idle'); // idle | phone-input | otp-input
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGoogle() {
    setError('');
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) setError(oauthError.message);
    // Success case: browser redirects away, koi further code yahan nahi chalega
  }

  async function handleSendOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({ phone });
      if (otpError) throw otpError;
      setMode('otp-input');
    } catch (err) {
      setError(err.message || 'Could not send OTP. Check the phone number format (+91XXXXXXXXXX).');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({ phone, token: otp, type: 'sms' });
      if (verifyError) throw verifyError;
      onAuthenticated(data.session.access_token);
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="social-auth">
      <button type="button" className="btn-google" onClick={handleGoogle}>
        <svg width="18" height="18" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86a5.24 5.24 0 0 1-4.92-3.63H1.06v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M4.08 10.79A5.4 5.4 0 0 1 3.8 9c0-.62.11-1.23.28-1.79V4.88H1.06A9 9 0 0 0 0 9c0 1.45.35 2.83 1.06 4.12l3.02-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 1.06 4.88l3.02 2.33A5.24 5.24 0 0 1 9 3.58z"/></svg>
        Continue with Google
      </button>

      {mode === 'idle' && (
        <button type="button" className="btn-secondary" style={{ width: '100%', marginTop: 10 }} onClick={() => setMode('phone-input')}>
          📱 Continue with Phone
        </button>
      )}

      {mode === 'phone-input' && (
        <form onSubmit={handleSendOtp} style={{ marginTop: 10 }}>
          <label>Phone Number (with country code)</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919999999999" required />
          <button type="submit" className="btn-secondary" style={{ width: '100%', marginTop: 8 }} disabled={loading}>
            {loading ? 'Sending OTP...' : 'Send OTP'}
          </button>
        </form>
      )}

      {mode === 'otp-input' && (
        <form onSubmit={handleVerifyOtp} style={{ marginTop: 10 }}>
          <label>Enter the 6-digit code sent to {phone}</label>
          <input value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" maxLength={6} required />
          <button type="submit" className="btn-secondary" style={{ width: '100%', marginTop: 8 }} disabled={loading}>
            {loading ? 'Verifying...' : 'Verify & Continue'}
          </button>
        </form>
      )}

      {error && <div className="error-box" style={{ marginTop: 10 }}>{error}</div>}
    </div>
  );
}
