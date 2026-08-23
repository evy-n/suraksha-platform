// =====================================================================
// CHECKLIST PAGE — v3, accountability-safe
// Path: /checklist
// Backend calls:
//   GET   /api/user/compliance/checklist
//   PATCH /api/user/compliance/checklist/:itemId  (ab { status, note })
//
// IMPORTANT CHANGE: Ab checkbox pe ek click se turant toggle NAHI hota.
// Har action (complete karna YA uncheck karna) explicit confirmation
// maangta hai — taaki koi galti se (ya jaan-bujh kar) fake compliance
// claim na kar sake. Complete karte waqt optional evidence-note bhi le
// sakte ho. Backend har change ko "kisne, kab, kyun" ke saath permanently
// log karta hai (Audit Logs mein).
// =====================================================================
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconChecklist, IconCookie, IconRadar, IconDocument, IconGraduationCap, IconCheck } from '../components/icons';

const CATEGORY_META = {
  CONSENT: { label: 'Consent', icon: IconCookie },
  SECURITY: { label: 'Security', icon: IconRadar },
  DOCUMENTATION: { label: 'Documentation', icon: IconDocument },
  TRAINING: { label: 'Training', icon: IconGraduationCap },
};

const FILTERS = ['All', 'Pending', 'Completed'];

export default function Checklist() {
  const { t } = useLanguage();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmingRevert, setConfirmingRevert] = useState(null); // itemId jiska "undo" confirm ho raha hai
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadItems();
  }, []);

  function loadItems() {
    setLoading(true);
    apiClient.get('/compliance/checklist').then((res) => setItems(res.data.items)).finally(() => setLoading(false));
  }

  function startExpand(item) {
    if (item.status === 'COMPLETED') return; // completed items expand nahi hote, sirf "Undo" dikhta hai
    setExpandedId(expandedId === item.id ? null : item.id);
    setNoteDraft('');
  }

  async function confirmComplete(item) {
    setSaving(true);
    try {
      const res = await apiClient.patch(`/compliance/checklist/${item.id}`, { status: 'COMPLETED', note: noteDraft });
      setItems((prev) => prev.map((i) => (i.id === item.id ? res.data.item : i)));
      setExpandedId(null);
      setNoteDraft('');
    } catch (err) {
      loadItems();
    } finally {
      setSaving(false);
    }
  }

  async function confirmRevert(item) {
    setSaving(true);
    try {
      const res = await apiClient.patch(`/compliance/checklist/${item.id}`, { status: 'PENDING' });
      setItems((prev) => prev.map((i) => (i.id === item.id ? res.data.item : i)));
      setConfirmingRevert(null);
    } catch (err) {
      loadItems();
    } finally {
      setSaving(false);
    }
  }

  const categories = [...new Set(items.map((i) => i.category))];
  const totalCompleted = items.filter((i) => i.status === 'COMPLETED').length;
  const overallPercent = items.length === 0 ? 0 : Math.round((totalCompleted / items.length) * 100);

  const filteredItemsFor = (category) => {
    const catItems = items.filter((i) => i.category === category);
    if (filter === 'Pending') return catItems.filter((i) => i.status !== 'COMPLETED');
    if (filter === 'Completed') return catItems.filter((i) => i.status === 'COMPLETED');
    return catItems;
  };

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconChecklist} title={t('title_checklist')} description={t('desc_checklist')} />

        {!loading && (
          <div className="card checklist-overview">
            <div className="checklist-overview-top">
              <span className="hint-text" style={{ margin: 0 }}>Overall Progress</span>
              <span className="checklist-overview-percent">{overallPercent}%</span>
            </div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${overallPercent}%` }} /></div>
          </div>
        )}

        <div className="info-box">
          🔒 Har item complete/undo karna record hota hai — kaun, kab, aur kyun. Isse compliance score genuine rehta hai.
        </div>

        <div className="filter-tabs">
          {FILTERS.map((f) => (
            <button key={f} className={`filter-tab ${filter === f ? 'filter-tab-active' : ''}`} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>

        {loading ? (
          <p>Loading checklist...</p>
        ) : (
          categories.map((category) => {
            const catItems = items.filter((i) => i.category === category);
            const catCompleted = catItems.filter((i) => i.status === 'COMPLETED').length;
            const catPercent = catItems.length === 0 ? 0 : Math.round((catCompleted / catItems.length) * 100);
            const meta = CATEGORY_META[category] || { label: category, icon: IconChecklist };
            const visibleItems = filteredItemsFor(category);
            if (visibleItems.length === 0) return null;

            return (
              <div key={category} className="card category-block">
                <div className="category-block-header">
                  <div className="category-block-icon"><meta.icon size={17} /></div>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: 0 }}>{meta.label}</h3>
                    <div className="progress-track" style={{ marginTop: 6 }}><div className="progress-fill" style={{ width: `${catPercent}%` }} /></div>
                  </div>
                  <span className="category-block-count">{catCompleted}/{catItems.length}</span>
                </div>

                <AnimatePresence>
                  {visibleItems.map((item) => (
                    <motion.div key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <div className="task-row" onClick={() => startExpand(item)} style={{ cursor: item.status === 'COMPLETED' ? 'default' : 'pointer' }}>
                        <span className={`custom-checkbox ${item.status === 'COMPLETED' ? 'custom-checkbox-checked' : ''}`}>
                          {item.status === 'COMPLETED' && <IconCheck size={13} />}
                        </span>
                        <div style={{ flex: 1 }}>
                          <span className={item.status === 'COMPLETED' ? 'completed-text' : ''}>{item.title}</span>
                          {item.status === 'COMPLETED' && (
                            <div className="task-audit-line">
                              Completed by <b>{item.completedBy}</b> on {new Date(item.completedAt).toLocaleDateString('en-IN')}
                              {item.note && <> — "{item.note}"</>}
                            </div>
                          )}
                        </div>
                        {item.status === 'COMPLETED' && (
                          <button
                            className="btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            onClick={(e) => { e.stopPropagation(); setConfirmingRevert(item.id); }}
                          >
                            Undo
                          </button>
                        )}
                      </div>

                      {/* ---- Inline confirm panel: marking COMPLETE ---- */}
                      {expandedId === item.id && (
                        <div className="checklist-confirm-panel">
                          <label>Evidence / notes (optional, recommended)</label>
                          <textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            rows={2}
                            placeholder="e.g. Published at /privacy-policy on our site"
                          />
                          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                            <button className="btn-primary" style={{ width: 'auto', margin: 0 }} disabled={saving} onClick={() => confirmComplete(item)}>
                              {saving ? 'Saving...' : 'Confirm Complete'}
                            </button>
                            <button className="btn-secondary" onClick={() => setExpandedId(null)}>Cancel</button>
                          </div>
                        </div>
                      )}

                      {/* ---- Inline confirm panel: UNDO (reverting completed → pending) ---- */}
                      {confirmingRevert === item.id && (
                        <div className="checklist-confirm-panel checklist-confirm-panel-danger">
                          <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
                            ⚠️ Are you sure? Marking this incomplete will lower your compliance score and is recorded in the audit log.
                          </p>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button className="btn-danger" disabled={saving} onClick={() => confirmRevert(item)}>
                              {saving ? 'Saving...' : 'Yes, mark incomplete'}
                            </button>
                            <button className="btn-secondary" onClick={() => setConfirmingRevert(null)}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
