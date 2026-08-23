// =====================================================================
// VENDOR QUESTIONNAIRE PAGE
// Path: /vendor-questionnaire
// Backend calls:
//   GET  /api/user/vendor-questionnaire/preview   → answers bina PDF banaye
//   POST /api/user/vendor-questionnaire/generate  → PDF banata hai
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconClipboardCheck } from '../components/icons';

export default function VendorQuestionnaire() {
  const { t } = useLanguage();
  const [answers, setAnswers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [document, setDocument] = useState(null);

  useEffect(() => {
    apiClient.get('/vendor-questionnaire/preview').then((res) => setAnswers(res.data.answers)).finally(() => setLoading(false));
  }, []);

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await apiClient.post('/vendor-questionnaire/generate');
      setDocument(res.data.document);
    } finally {
      setGenerating(false);
    }
  }

  function download() {
    // Naye tab mein PDF preview kholta hai — force-download nahi
    apiClient.get(`/documents/${document.id}/download`, { responseType: 'blob' }).then((res) => {
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  function answerColor(a) {
    if (a === 'Yes') return '#16A34A';
    if (a === 'No') return '#DC2626';
    return '#6B7280';
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconClipboardCheck} title={t('title_vendor')} description={t('desc_vendor')} />
        <p className="hint-text">
          Jab tumhara koi B2B client (bank, corporate) security questionnaire maange, yeh tool tumhare
          real compliance/security data se auto-answer karke ek professional PDF bana deta hai.
        </p>

        <div className="card">
          <button className="btn-primary" disabled={generating} onClick={handleGenerate}>
            {generating ? 'Generating PDF...' : 'Generate Questionnaire PDF'}
          </button>
          {document && (
            <button className="btn-secondary" style={{ marginLeft: 10 }} onClick={download}>
              View PDF (opens new tab)
            </button>
          )}
        </div>

        <div className="card">
          <h3>Preview — Auto-Filled Answers</h3>
          {loading ? (
            <p>Loading...</p>
          ) : (
            answers?.map((qa, i) => (
              <div key={i} className="finding-row">
                <span><b>{i + 1}. {qa.question}</b></span>
                <span style={{ color: answerColor(qa.answer), fontWeight: 700 }}>{qa.answer}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
