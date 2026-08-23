// =====================================================================
// WIDGET BUILDER PAGE
// Path: /widget
// Backend calls:
//   POST /api/user/widget/generate
//   GET  /api/user/widget
//   GET  /api/user/widget/:widgetId/logs   ← REAL consent data (Accept/Reject counts)
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconCookie } from '../components/icons';

export default function WidgetBuilder() {
  const { t } = useLanguage();
  const [bannerText, setBannerText] = useState('We use cookies and collect data as per our Privacy Policy.');
  const [themeColor, setThemeColor] = useState('#1F2937');
  const [widgets, setWidgets] = useState([]);
  const [latestSnippet, setLatestSnippet] = useState('');
  const [loading, setLoading] = useState(false);

  // Kaunse widget ke consent logs abhi expand/khule hain, aur unka data
  const [expandedWidgetId, setExpandedWidgetId] = useState(null);
  const [logsData, setLogsData] = useState(null);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    apiClient.get('/widget').then((res) => setWidgets(res.data.widgets));
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.post('/widget/generate', { bannerText, themeColor });
      setLatestSnippet(res.data.embedSnippet);
      setWidgets((prev) => [res.data.widget, ...prev]);
    } finally {
      setLoading(false);
    }
  }

  // Widget row pe click karne se uske real consent logs (Accept/Reject
  // counts + recent events) load hote hain — yeh REAL DATA hai, kisi
  // visitor ka email/naam nahi, sirf anonymous accept/reject count.
  async function toggleLogs(widget) {
    if (expandedWidgetId === widget.id) {
      setExpandedWidgetId(null);
      setLogsData(null);
      return;
    }
    setExpandedWidgetId(widget.id);
    setLogsLoading(true);
    try {
      const res = await apiClient.get(`/widget/${widget.id}/logs`);
      setLogsData(res.data);
    } finally {
      setLogsLoading(false);
    }
  }

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconCookie} title={t('title_widget')} description={t('desc_widget')} />

        <div className="card">
          <form onSubmit={handleGenerate}>
            <label>Banner Text</label>
            <textarea value={bannerText} onChange={(e) => setBannerText(e.target.value)} rows={3} />

            <label>Theme Color</label>
            <input type="color" value={themeColor} onChange={(e) => setThemeColor(e.target.value)} />

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Generating...' : 'Generate Widget Code'}
            </button>
          </form>
        </div>

        {latestSnippet && (
          <div className="card">
            <h3>✅ Copy this code onto your website (inside &lt;head&gt;)</h3>
            <pre className="code-block">{latestSnippet}</pre>
            <p className="hint-text">
              Yeh script real hai — jahan bhi paste karoge, wahan banner dikhega aur
              Accept/Reject click backend mein log hoga (neeche "View consent logs" se dekh sakte ho).
            </p>
          </div>
        )}

        {/* Live preview of how the banner will look */}
        <div className="card">
          <h3>Preview</h3>
          <div className="widget-preview" style={{ background: themeColor }}>
            <span>{bannerText}</span>
            <button className="btn-preview-accept">Accept</button>
          </div>
        </div>

        <div className="card">
          <h3>Your Widgets ({widgets.length})</h3>
          {widgets.length === 0 && <p>No widgets generated yet.</p>}
          {widgets.map((w) => (
            <div key={w.id}>
              <div className="document-row">
                <span>Widget ID: {w.widgetCode}</span>
                <span>{new Date(w.createdAt).toLocaleDateString('en-IN')}</span>
                <button className="btn-secondary" onClick={() => toggleLogs(w)}>
                  {expandedWidgetId === w.id ? 'Hide logs' : 'View consent logs'}
                </button>
              </div>

              {expandedWidgetId === w.id && (
                <div className="logs-panel">
                  {logsLoading ? (
                    <p>Loading logs...</p>
                  ) : logsData && logsData.summary.total === 0 ? (
                    <p>No consent events recorded yet for this widget.</p>
                  ) : (
                    logsData && (
                      <>
                        <div className="logs-summary">
                          <span>✅ Accepted: {logsData.summary.totalAccept}</span>
                          <span>❌ Rejected: {logsData.summary.totalReject}</span>
                        </div>
                        {logsData.logs.slice(0, 10).map((log) => (
                          <div key={log.id} className="category-row">
                            <span>{log.action} — visitor {log.visitorId.slice(0, 10)}...</span>
                            <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                          </div>
                        ))}
                      </>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
