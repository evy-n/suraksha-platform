// =====================================================================
// DOCUMENT GENERATOR PAGE
// Path: /documents
// Backend calls:
//   POST /api/user/documents/privacy-policy
//   POST /api/user/documents/certificate
//   GET  /api/user/documents
//   GET  /api/user/documents/:id/download
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconDocument } from '../components/icons';

export default function DocumentGenerator() {
  const { t } = useLanguage();
  const [documents, setDocuments] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadDocuments();
  }, []);

  function loadDocuments() {
    apiClient.get('/documents').then((res) => setDocuments(res.data.documents));
  }

  async function generatePolicy() {
    setGenerating(true);
    setMessage('');
    try {
      await apiClient.post('/documents/privacy-policy');
      setMessage('✅ Privacy Policy generated!');
      loadDocuments();
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Generation failed.'));
    } finally {
      setGenerating(false);
    }
  }

  async function generateCertificate() {
    setGenerating(true);
    setMessage('');
    try {
      await apiClient.post('/documents/certificate');
      setMessage('✅ Certificate generated!');
      loadDocuments();
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Generation failed.'));
    } finally {
      setGenerating(false);
    }
  }

  function download(doc) {
    // Ab yeh PDF ko ek NAYE TAB mein preview ke liye kholta hai (window.open)
    // — user wahan se dekh ke, chahe to save kar sakta hai. Force-download
    // se better UX hai jab bhi document dekhna ho.
    apiClient
      .get(`/documents/${doc.id}/download`, { responseType: 'blob' })
      .then((res) => {
        const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
        window.open(url, '_blank', 'noopener,noreferrer');
      });
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconDocument} title={t('title_documents')} description={t('desc_documents')} />

        <div className="card">
          <h3>Privacy Policy</h3>
          <p>Auto-generate a DPDPA-aligned privacy policy for your business.</p>
          <button className="btn-primary" onClick={generatePolicy} disabled={generating}>
            {generating ? 'Generating...' : 'Generate Privacy Policy'}
          </button>
        </div>

        <div className="card">
          <h3>Compliance Certificate</h3>
          <p>Available once your compliance score crosses 50%.</p>
          <button className="btn-primary" onClick={generateCertificate} disabled={generating}>
            {generating ? 'Generating...' : 'Generate Certificate'}
          </button>
        </div>

        {message && <div className="info-box">{message}</div>}

        <div className="card">
          <h3>Your Documents</h3>
          {documents.length === 0 && <p>No documents generated yet.</p>}
          {documents.map((doc) => (
            <div key={doc.id} className="document-row">
              <span>{doc.type.replace('_', ' ')} — {new Date(doc.generatedAt).toLocaleDateString('en-IN')}</span>
              <button className="btn-secondary" onClick={() => download(doc)}>View (opens new tab)</button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
