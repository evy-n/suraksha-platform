// =====================================================================
// PROFILE PAGE
// Path: /profile
// Backend calls:
//   GET   /api/user/profile
//   PATCH /api/user/profile
//
// User-level details (company-level details are in /settings, alag hai).
// Yahan logout button aur poora language selection bhi hai.
// =====================================================================
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGES } from '../i18n/translations';
import { IconUsers, IconLogout, IconCheck } from '../components/icons';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const { logout } = useAuth();
  const { language, changeLanguage, t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    apiClient
      .get('/profile')
      .then((res) => {
        setProfile(res.data.profile);
        setForm({ name: res.data.profile.name, phone: res.data.profile.phone || '' });
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await apiClient.patch('/profile', form);
      setProfile(res.data.profile);
      setMessage('Profile updated.');
    } catch (err) {
      setMessage(err.response?.data?.error || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconUsers} title={t('title_profile')} description={t('desc_profile')} />

        {loading ? (
          <p>Loading...</p>
        ) : (
          <>
            <div className="card">
              <h3>Personal Details</h3>
              <form onSubmit={handleSave}>
                <label>Name</label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />

                <label>Email (cannot be changed)</label>
                <input value={profile.email} disabled />

                <label>Phone</label>
                <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+919999999999" />

                <label>Role</label>
                <input value={profile.role} disabled />

                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
              {message && <div className="info-box" style={{ marginTop: 16 }}>{message}</div>}
            </div>

            <div className="card">
              <h3>Language</h3>
              <p className="hint-text">Choose the language SuRaksha's navigation and homepage use.</p>
              <div className="language-grid">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    className={`language-option-card ${language === lang.code ? 'language-option-card-active' : ''}`}
                    onClick={() => changeLanguage(lang.code)}
                  >
                    <span>{lang.native}</span>
                    {language === lang.code && <IconCheck size={16} />}
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <h3>Session</h3>
              <button className="btn-danger" onClick={handleLogout}>
                <IconLogout size={15} style={{ marginRight: 6 }} />
                Log Out
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
