// =====================================================================
// NOTIFICATION SETTINGS PAGE
// Path: /notification-settings
// Backend calls:
//   GET   /api/user/notifications/settings
//   PATCH /api/user/notifications/settings
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconBell } from '../components/icons';

export default function NotificationSettings() {
  const { t } = useLanguage();
  const [settings, setSettings] = useState({ emailOptIn: true, whatsappOptIn: false, whatsappNumber: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiClient
      .get('/notifications/settings')
      .then((res) => setSettings({ ...res.data.settings, whatsappNumber: res.data.settings.whatsappNumber || '' }))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await apiClient.patch('/notifications/settings', settings);
      setSettings({ ...res.data.settings, whatsappNumber: res.data.settings.whatsappNumber || '' });
      setMessage('✅ Preferences saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconBell} title={t('title_notifications')} description={t('desc_notifications')} />
        <p className="hint-text">
          Breach alerts, welcome messages, aur reminders yahan set ki gayi preferences follow karte hain.
        </p>

        {loading ? (
          <p>Loading...</p>
        ) : (
          <div className="card">
            <form onSubmit={handleSave}>
              <label className="checklist-item">
                <input
                  type="checkbox"
                  checked={settings.emailOptIn}
                  onChange={(e) => setSettings((s) => ({ ...s, emailOptIn: e.target.checked }))}
                />
                <span>📧 Email notifications (welcome messages, breach alerts)</span>
              </label>

              <label className="checklist-item">
                <input
                  type="checkbox"
                  checked={settings.whatsappOptIn}
                  onChange={(e) => setSettings((s) => ({ ...s, whatsappOptIn: e.target.checked }))}
                />
                <span>💬 WhatsApp notifications</span>
              </label>

              <label>WhatsApp Number (with country code)</label>
              <input
                value={settings.whatsappNumber}
                onChange={(e) => setSettings((s) => ({ ...s, whatsappNumber: e.target.value }))}
                placeholder="+919999999999"
              />

              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </form>
            {message && <div className="info-box" style={{ marginTop: 16 }}>{message}</div>}
          </div>
        )}
      </div>
    </>
  );
}
