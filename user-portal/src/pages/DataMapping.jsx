// =====================================================================
// DATA MAPPING DASHBOARD PAGE
// Path: /data-mapping
// Backend calls:
//   POST   /api/user/data-map
//   GET    /api/user/data-map
//   DELETE /api/user/data-map/:id
//
// "Visual dashboard" — har entry ko Source → Storage → (Third Party)
// flow ke roop mein cards mein dikhate hain, plain table nahi.
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconMap } from '../components/icons';

export default function DataMapping() {
  const { t } = useLanguage();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    dataType: '', source: '', storageLocation: '', purpose: '', sharedWithThirdParty: false, thirdPartyName: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadEntries();
  }, []);

  function loadEntries() {
    setLoading(true);
    apiClient.get('/data-map').then((res) => setEntries(res.data.entries)).finally(() => setLoading(false));
  }

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/data-map', form);
      setForm({ dataType: '', source: '', storageLocation: '', purpose: '', sharedWithThirdParty: false, thirdPartyName: '' });
      loadEntries();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    try {
      await apiClient.delete(`/data-map/${id}`);
    } catch (err) {
      loadEntries();
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconMap} title={t('title_data_mapping')} description={t('desc_data_mapping')} />
        <p className="hint-text">
          Declare karein ki kaunsa data kaha se aata hai, kaha store hota hai, aur kisi third-party ko share hota hai ya nahi —
          yeh DPDPA audit ke liye zaroori documentation hai.
        </p>

        <div className="card">
          <h3>Add a Data Flow</h3>
          <form onSubmit={handleSubmit}>
            <label>What data is this? (e.g. Customer Email, Payment Details)</label>
            <input value={form.dataType} onChange={(e) => updateField('dataType', e.target.value)} required />

            <label>Where does it come from? (e.g. Signup Form, Checkout Page)</label>
            <input value={form.source} onChange={(e) => updateField('source', e.target.value)} required />

            <label>Where is it stored? (e.g. AWS Mumbai - Users DB)</label>
            <input value={form.storageLocation} onChange={(e) => updateField('storageLocation', e.target.value)} required />

            <label>Why do you collect it?</label>
            <input value={form.purpose} onChange={(e) => updateField('purpose', e.target.value)} required />

            <label className="checklist-item">
              <input
                type="checkbox"
                checked={form.sharedWithThirdParty}
                onChange={(e) => updateField('sharedWithThirdParty', e.target.checked)}
              />
              <span>Shared with a third party?</span>
            </label>

            {form.sharedWithThirdParty && (
              <>
                <label>Third-party name</label>
                <input value={form.thirdPartyName} onChange={(e) => updateField('thirdPartyName', e.target.value)} placeholder="e.g. Razorpay, Shiprocket" />
              </>
            )}

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add to Data Map'}
            </button>
          </form>
        </div>

        <h3>Your Data Flows ({entries.length})</h3>
        {loading && <p>Loading...</p>}
        {!loading && entries.length === 0 && <p>No data flows mapped yet.</p>}

        {entries.map((entry) => (
          <div key={entry.id} className="data-flow-card">
            <div className="data-flow-row">
              <span className="data-flow-box">{entry.source}</span>
              <span className="data-flow-arrow">→</span>
              <span className="data-flow-box">{entry.dataType}</span>
              <span className="data-flow-arrow">→</span>
              <span className="data-flow-box storage">{entry.storageLocation}</span>
              {entry.sharedWithThirdParty && (
                <>
                  <span className="data-flow-arrow">→</span>
                  <span className="data-flow-box third-party">⚠️ {entry.thirdPartyName || 'Third Party'}</span>
                </>
              )}
              <button className="delete-btn" onClick={() => handleDelete(entry.id)}>Delete</button>
            </div>
            <div className="data-flow-purpose">Purpose: {entry.purpose}</div>
          </div>
        ))}
      </div>
    </>
  );
}
