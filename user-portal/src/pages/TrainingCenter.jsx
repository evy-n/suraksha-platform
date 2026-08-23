// =====================================================================
// EMPLOYEE TRAINING CENTER PAGE
// Path: /training
// Backend calls:
//   GET  /api/user/training/modules
//   POST /api/user/training/modules/:id/complete
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconGraduationCap } from '../components/icons';

const CATEGORY_LABELS = {
  PHISHING: '🎣 Phishing',
  PASSWORDS: '🔑 Passwords',
  DATA_HANDLING: '🗂️ Data Handling',
  PHYSICAL_SECURITY: '🏢 Physical Security',
  INCIDENT_RESPONSE: '🚨 Incident Response',
};

export default function TrainingCenter() {
  const { t } = useLanguage();
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openModuleId, setOpenModuleId] = useState(null);
  const [completing, setCompleting] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadModules();
  }, []);

  function loadModules() {
    setLoading(true);
    apiClient.get('/training/modules').then((res) => setModules(res.data.modules)).finally(() => setLoading(false));
  }

  async function handleComplete(moduleId) {
    setCompleting(moduleId);
    try {
      const res = await apiClient.post(`/training/modules/${moduleId}/complete`);
      if (res.data.checklistAutoCompleted) {
        setMessage('✅ All training modules complete! Checklist item auto-marked complete too.');
      }
      loadModules();
    } finally {
      setCompleting(null);
    }
  }

  const completedCount = modules.filter((m) => m.completed).length;

  // Simple markdown-ish rendering: **bold** and line breaks
  function renderContent(content) {
    const parts = content.split(/\*\*(.*?)\*\*/g);
    return parts.map((part, i) =>
      i % 2 === 1 ? <b key={i}>{part}</b> : part.split('\n').map((line, j) => <React.Fragment key={j}>{line}<br /></React.Fragment>)
    );
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconGraduationCap} title={t('title_training')} description={t('desc_training')} />
        <p className="hint-text">
          {completedCount} of {modules.length} modules completed. Har module 4-6 minute ka hai.
        </p>

        {message && <div className="info-box">{message}</div>}

        {loading && <p>Loading...</p>}

        {modules.map((m) => (
          <div key={m.id} className="card">
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
              onClick={() => setOpenModuleId(openModuleId === m.id ? null : m.id)}
            >
              <div>
                <span style={{ fontSize: 12, color: '#6B7280' }}>{CATEGORY_LABELS[m.category] || m.category}</span>
                <h3 style={{ margin: '4px 0' }}>
                  {m.completed && '✅ '}{m.title}
                </h3>
                <span className="hint-text">{m.durationMinutes} min read</span>
              </div>
              <span>{openModuleId === m.id ? '▲' : '▼'}</span>
            </div>

            {openModuleId === m.id && (
              <div style={{ marginTop: 16, fontSize: 14, lineHeight: 1.6 }}>
                {renderContent(m.content)}
                {!m.completed && (
                  <button
                    className="btn-primary"
                    style={{ marginTop: 16, width: 'auto' }}
                    disabled={completing === m.id}
                    onClick={() => handleComplete(m.id)}
                  >
                    {completing === m.id ? 'Marking...' : 'Mark as Complete'}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
