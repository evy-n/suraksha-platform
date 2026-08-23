// =====================================================================
// COMPANY SETTINGS PAGE
// Path: /settings
// Backend calls (yeh backend pehle se bana hua tha, bas yeh UI missing thi):
//   GET   /api/user/company
//   PATCH /api/user/company
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconBuilding } from '../components/icons';

export default function CompanySettings() {
  const { t } = useLanguage();
  const [company, setCompany] = useState(null);
  const [form, setForm] = useState({ name: '', gstin: '', size: '1-10' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiClient
      .get('/company')
      .then((res) => {
        setCompany(res.data.company);
        setForm({
          name: res.data.company.name || '',
          gstin: res.data.company.gstin || '',
          size: res.data.company.size || '1-10',
        });
      })
      .finally(() => setLoading(false));
  }, []);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await apiClient.patch('/company', form);
      setCompany(res.data.company);
      setMessage('✅ Saved successfully.');
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Could not save changes.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconBuilding} title={t('title_company_settings')} description={t('desc_company_settings')} />

        {loading ? (
          <p>Loading...</p>
        ) : (
          <>
            <div className="card">
              <h3>Company Profile</h3>
              <form onSubmit={handleSave}>
                <label>Company Name</label>
                <input value={form.name} onChange={(e) => updateField('name', e.target.value)} required />

                <label>GSTIN (optional)</label>
                <input value={form.gstin} onChange={(e) => updateField('gstin', e.target.value)} placeholder="22AAAAA0000A1Z5" />

                <label>Company Size</label>
                <select value={form.size} onChange={(e) => updateField('size', e.target.value)}>
                  <option value="1-10">1-10 employees</option>
                  <option value="11-50">11-50 employees</option>
                  <option value="51-200">51-200 employees</option>
                  <option value="200+">200+ employees</option>
                </select>

                <label>Sector (locked — contact support to change)</label>
                <input value={company?.sector || ''} disabled />

                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
              {message && <div className="info-box" style={{ marginTop: 16 }}>{message}</div>}
            </div>

            <div className="card">
              <h3>Subscription</h3>
              <div className="category-row">
                <span>Current Plan</span>
                <span><b>{company?.subscription?.planType || 'STARTER'}</b></span>
              </div>
              <div className="category-row">
                <span>Status</span>
                <span>{company?.subscription?.status || 'ACTIVE'}</span>
              </div>
              <p className="hint-text">
                Plan upgrades / billing integration (Razorpay) is on our roadmap — not connected in this MVP yet.
              </p>
            </div>
          </>
        )}
      </div>
    </>
  );
}
