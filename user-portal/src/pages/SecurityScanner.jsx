// =====================================================================
// SECURITY SCAN PAGE — v4
// Path: /security-scan
// Backend calls:
//   POST  /api/user/security/scan
//   GET   /api/user/security/scans
//   GET   /api/user/security/monitoring
//   PATCH /api/user/security/monitoring
//   GET   /api/user/security/breach-check      (naya)
//   PATCH /api/user/security/report-frequency  (naya)
//
// v4: remediation guidance har failing check ke saath, breach/leaked-
// credential monitoring, LIVE WebSocket alerts (scheduled scan complete
// hote hi turant dikhta hai, refresh ki zaroorat nahi), weekly/monthly
// email report toggle.
// =====================================================================
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import apiClient from '../api/client';
import { createUserSocket } from '../api/socket';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import ScoreGauge from '../components/ScoreGauge';
import { IconRadar, IconCheck, IconAlertTriangle } from '../components/icons';

const CHECK_GROUPS = {
  'Transport Security': ['HTTPS Enforced', 'SSL Certificate', 'HSTS Header', 'TLS Version'],
  'Application Security': ['Content-Security-Policy', 'Clickjacking Protection', 'MIME-Sniffing Protection', 'Exposed Sensitive File', 'Exposed Sensitive Files', 'Cookie Security Flags', 'Server Version Disclosure'],
  'Email Security': ['SPF Record (Email)', 'DMARC Record (Email)'],
  'Network & Infrastructure': ['Open Port Scan', 'Known CVE Lookup', 'Expanded Exposed Files', 'Directory Listing', 'Subdomain Exposure'],
  'Reputation': ['Blocklist / Reputation', 'WAF Detection'],
};

function groupFindings(findings) {
  const groups = {};
  Object.keys(CHECK_GROUPS).forEach((g) => (groups[g] = []));
  groups['Other'] = [];
  findings.forEach((f) => {
    const groupName = Object.keys(CHECK_GROUPS).find((g) => CHECK_GROUPS[g].includes(f.check)) || 'Other';
    groups[groupName].push(f);
  });
  return groups;
}

function statusIcon(status) {
  if (status === 'PASS') return <IconCheck size={15} style={{ color: '#059669' }} />;
  return <IconAlertTriangle size={15} style={{ color: status === 'WARNING' ? '#D97706' : '#DC2626' }} />;
}

export default function SecurityScanner() {
  const { t } = useLanguage();
  const [url, setUrl] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [latestResult, setLatestResult] = useState(null);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);

  const [monitoring, setMonitoring] = useState(null);
  const [monitoringUrl, setMonitoringUrl] = useState('');
  const [savingMonitoring, setSavingMonitoring] = useState(false);
  const [monitoringMessage, setMonitoringMessage] = useState('');
  const [reportFrequency, setReportFrequency] = useState('WEEKLY');

  const [breachResults, setBreachResults] = useState(null);
  const [checkingBreaches, setCheckingBreaches] = useState(false);

  const [liveAlert, setLiveAlert] = useState(null);

  useEffect(() => {
    loadHistory();
    loadMonitoring();

    // ---- LIVE ALERTS: same Socket.io connection jo DPO Chat use karta hai,
    // reuse kar rahe hain — company room mein already joined hote hain connect pe ----
    const socket = createUserSocket();
    socket.on('security-alert', (alert) => {
      setLiveAlert(alert);
      loadHistory();
    });
    socket.on('scan-complete', () => {
      loadHistory();
    });

    return () => socket.disconnect();
  }, []);

  function loadHistory() {
    apiClient.get('/security/scans').then((res) => setHistory(res.data.scans));
  }

  function loadMonitoring() {
    apiClient.get('/security/monitoring').then((res) => {
      setMonitoring(res.data);
      setMonitoringUrl(res.data.monitoredUrl || '');
      setReportFrequency(res.data.reportFrequency || 'WEEKLY');
    });
  }

  async function handleScan(e) {
    e.preventDefault();
    setError('');
    setScanning(true);
    setLatestResult(null);
    try {
      const res = await apiClient.post('/security/scan', { url });
      setLatestResult(res.data);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.error || 'Scan failed. Check the URL and try again.');
    } finally {
      setScanning(false);
    }
  }

  async function handleMonitoringSave(enable) {
    setSavingMonitoring(true);
    setMonitoringMessage('');
    try {
      const res = await apiClient.patch('/security/monitoring', { monitoredUrl: monitoringUrl, autoMonitoringEnabled: enable });
      setMonitoring((prev) => ({ ...prev, ...res.data }));
      setMonitoringMessage(enable ? 'Automatic monitoring enabled.' : 'Automatic monitoring disabled.');
    } catch (err) {
      setMonitoringMessage(err.response?.data?.error || 'Could not update monitoring settings.');
    } finally {
      setSavingMonitoring(false);
    }
  }

  async function handleReportFrequencyChange(freq) {
    setReportFrequency(freq);
    try {
      await apiClient.patch('/security/report-frequency', { frequency: freq });
    } catch (err) {
      // silent fail — settings load pe wapas sync ho jayega
    }
  }

  async function handleBreachCheck() {
    setCheckingBreaches(true);
    try {
      const res = await apiClient.get('/security/breach-check');
      setBreachResults(res.data.results);
    } finally {
      setCheckingBreaches(false);
    }
  }

  const trendData = history.slice().reverse().map((s, i) => ({ name: `#${i + 1}`, score: s.riskScore }));
  const groupedFindings = latestResult ? groupFindings(latestResult.findings) : null;

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconRadar} title={t('title_security')} description={t('desc_security')} />

        {/* ---- LIVE ALERT BANNER — Socket.io se turant, scheduled scan ke baad ---- */}
        {liveAlert && (
          <div className={`live-alert-banner ${liveAlert.severity === 'CRITICAL' ? 'live-alert-critical' : 'live-alert-warning'}`}>
            <IconAlertTriangle size={18} />
            <div style={{ flex: 1 }}>
              <b>Live Alert — {liveAlert.severity}</b>
              <div style={{ fontSize: 13 }}>{liveAlert.message}</div>
            </div>
            <button className="btn-secondary" onClick={() => setLiveAlert(null)}>Dismiss</button>
          </div>
        )}

        {/* ---- Automatic Monitoring ---- */}
        <div className="card">
          <h3>Automatic 24/7 Monitoring</h3>
          {!monitoring ? (
            <p>Loading...</p>
          ) : !monitoring.isEligible ? (
            <p className="hint-text">
              Automatic monitoring sirf <b>Growth</b> aur <b>Full MSSP</b> plans mein available hai.
              Current plan: <b>{monitoring.currentPlan}</b>. <a href="/billing">Upgrade →</a>
            </p>
          ) : (
            <>
              <label>Website to monitor automatically</label>
              <input value={monitoringUrl} onChange={(e) => setMonitoringUrl(e.target.value)} placeholder="yourcompany.com" />
              <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                <button className="btn-primary" style={{ width: 'auto' }} disabled={savingMonitoring} onClick={() => handleMonitoringSave(true)}>
                  {monitoring.autoMonitoringEnabled ? 'Monitoring ON — Update URL' : 'Enable Auto-Monitoring'}
                </button>
                {monitoring.autoMonitoringEnabled && (
                  <button className="btn-secondary" disabled={savingMonitoring} onClick={() => handleMonitoringSave(false)}>Disable</button>
                )}
              </div>
              {monitoring.autoMonitoringEnabled && (
                <div className="live-status-pill">
                  <span className="live-dot" /> Live monitoring active — you'll see alerts here instantly, no refresh needed
                </div>
              )}
              {monitoringMessage && <div className="info-box" style={{ marginTop: 12 }}>{monitoringMessage}</div>}

              <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--line)' }} />
              <label>Email summary reports</label>
              <div className="filter-tabs" style={{ marginTop: 6 }}>
                {['WEEKLY', 'MONTHLY', 'OFF'].map((f) => (
                  <button key={f} className={`filter-tab ${reportFrequency === f ? 'filter-tab-active' : ''}`} onClick={() => handleReportFrequencyChange(f)}>
                    {f === 'OFF' ? 'Off' : f.charAt(0) + f.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* ---- Breach / Leaked Credential Monitoring ---- */}
        <div className="card">
          <h3>Breach & Leaked Credential Monitoring</h3>
          <p className="hint-text">Checks your team's email addresses against real, public data-breach databases.</p>
          <button className="btn-primary" style={{ width: 'auto' }} disabled={checkingBreaches} onClick={handleBreachCheck}>
            {checkingBreaches ? 'Checking...' : 'Check Team Emails'}
          </button>

          {breachResults && (
            <div style={{ marginTop: 16 }}>
              {breachResults.map((r, i) => (
                <div key={i} className="finding-row-v2">
                  {r.status === 'CLEAN' ? <IconCheck size={15} style={{ color: '#059669' }} /> : <IconAlertTriangle size={15} style={{ color: r.status === 'EXPOSED' ? '#DC2626' : '#94A3B8' }} />}
                  <div>
                    <div className="finding-check-name">{r.email}</div>
                    <div className="hint-text" style={{ margin: 0 }}>{r.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ---- Manual Scan ---- */}
        <div className="card">
          <h3>Run a Manual Scan</h3>
          <form onSubmit={handleScan}>
            <label>Website URL</label>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="e.g. yourcompany.com" required />

            <label className="checklist-item" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} required />
              <span>Main confirm karta/karti hoon ki yeh meri apni website hai (ya scan karne ki permission hai).</span>
            </label>

            <button type="submit" className="btn-primary" disabled={scanning || !confirmed}>
              {scanning ? 'Deep scanning... (19 checks, may take up to 30 seconds)' : 'Run Security Scan'}
            </button>
          </form>
          {error && <div className="error-box" style={{ marginTop: 16 }}>{error}</div>}
        </div>

        {latestResult && (
          <>
            <div className="card scan-result-card">
              <ScoreGauge score={latestResult.scan.riskScore} />
              <div className="scan-result-meta">
                <p className="hint-text"><b>Scanned:</b> {latestResult.scannedUrl}</p>
                {latestResult.checklistAutoCompleted && (
                  <div className="info-box">✅ Checklist item auto-marked complete.</div>
                )}
                <div className="scan-pages-scanned">
                  {latestResult.pagesScanned?.map((p, i) => (
                    <span key={i} className={`page-scan-pill ${p.reachable ? 'page-scan-pill-ok' : 'page-scan-pill-fail'}`}>
                      {p.path} {p.reachable ? `· ${p.statusCode}` : '· unreachable'}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {Object.entries(groupedFindings).map(([groupName, findings], gi) => {
              if (findings.length === 0) return null;
              return (
                <motion.div
                  key={groupName}
                  className="card"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: gi * 0.08 }}
                >
                  <h3>{groupName}</h3>
                  {findings.map((f, i) => (
                    <motion.div
                      key={i}
                      className="finding-row-v2"
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.25, delay: gi * 0.08 + i * 0.04 }}
                    >
                      {statusIcon(f.status)}
                      <div style={{ flex: 1 }}>
                        <div className="finding-check-name">{f.check}</div>
                        <div className="hint-text" style={{ margin: 0 }}>{f.message}</div>
                        {f.fix && (
                          <div className="remediation-box">
                            <b>How to fix:</b> {f.fix}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              );
            })}

            <div className="card">
              <h3>Coverage Report</h3>
              <p className="hint-text" style={{ fontWeight: 600 }}>Automated checks ({latestResult.coverage?.automated.length}):</p>
              <ul style={{ fontSize: 13, color: 'var(--slate)' }}>
                {latestResult.coverage?.automated.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
              <p className="hint-text" style={{ fontWeight: 600, marginTop: 12, color: 'var(--coral)' }}>Requires manual verification:</p>
              <ul style={{ fontSize: 13, color: 'var(--coral)' }}>
                {latestResult.coverage?.manualVerificationRequired.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          </>
        )}

        <div className="card">
          <h3>Score History</h3>
          {trendData.length < 2 ? (
            <p className="hint-text">Run at least 2 scans to see a trend line.</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="score" stroke="#4F46E5" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}

          <div style={{ marginTop: 16 }}>
            {history.map((s) => (
              <div key={s.id} className="category-row">
                <span>Score: <b>{s.riskScore}/100</b> <span className="hint-text" style={{ margin: 0 }}>({s.triggeredBy === 'SCHEDULED' ? 'Auto' : 'Manual'})</span></span>
                <span>{new Date(s.scanDate).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
