// =====================================================================
// DASHBOARD PAGE — v2, enterprise-grade
// Path: /dashboard
// Backend calls:
//   GET /api/user/compliance/score
//   GET /api/user/security/scans   (trend chart + security KPI)
//   GET /api/user/breach            (open alerts KPI)
//
// Ab ek real KPI row, category-breakdown bar chart, aur security-score
// trend line hai (recharts se) — sirf ek ring + list nahi.
// =====================================================================
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconGrid, IconChecklist, IconRadar, IconChat, IconCreditCard, IconAlertTriangle, IconCheck } from '../components/icons';

const CATEGORY_LABELS = {
  CONSENT: 'Consent', SECURITY: 'Security', DOCUMENTATION: 'Docs', TRAINING: 'Training',
};

function KpiCard({ label, value, sub, icon: Icon, tone, delay }) {
  return (
    <motion.div
      className="kpi-card"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={`kpi-icon kpi-icon-${tone}`}><Icon size={18} /></div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">{label}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </motion.div>
  );
}

export default function Dashboard() {
  const { t } = useLanguage();
  const [scoreData, setScoreData] = useState(null);
  const [scans, setScans] = useState([]);
  const [openBreaches, setOpenBreaches] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiClient.get('/compliance/score'),
      apiClient.get('/security/scans').catch(() => ({ data: { scans: [] } })),
      apiClient.get('/breach').catch(() => ({ data: { reports: [] } })),
    ])
      .then(([scoreRes, scansRes, breachRes]) => {
        setScoreData(scoreRes.data);
        setScans(scansRes.data.scans || []);
        setOpenBreaches((breachRes.data.reports || []).filter((r) => r.status === 'OPEN').length);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !scoreData) {
    return (
      <>
        <Navbar />
        <div className="page-container"><p>Loading your compliance status...</p></div>
      </>
    );
  }

  const categoryData = Object.entries(scoreData.byCategory || {}).map(([key, v]) => ({
    name: CATEGORY_LABELS[key] || key,
    completed: v.completed,
    remaining: v.total - v.completed,
  }));

  const scanTrend = scans
    .slice()
    .reverse()
    .map((s, i) => ({ name: `Scan ${i + 1}`, score: s.riskScore }));

  const latestSecurityScore = scans[0]?.riskScore ?? null;

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconGrid} title={t('title_dashboard')} description={t('desc_dashboard')} />

        {/* ---- KPI ROW ---- */}
        <div className="kpi-row">
          <KpiCard label="Compliance Score" value={`${scoreData.scorePercent}%`} sub={`${scoreData.completed}/${scoreData.total} tasks done`} icon={IconChecklist} tone="primary" delay={0.02} />
          <KpiCard label="Security Score" value={latestSecurityScore !== null ? `${latestSecurityScore}/100` : '—'} sub={latestSecurityScore !== null ? 'Latest scan' : 'No scans yet'} icon={IconRadar} tone="teal" delay={0.06} />
          <KpiCard label="Open Alerts" value={openBreaches} sub={openBreaches > 0 ? 'Needs attention' : 'All clear'} icon={IconAlertTriangle} tone={openBreaches > 0 ? 'coral' : 'teal'} delay={0.10} />
          <KpiCard label="Tasks Remaining" value={scoreData.total - scoreData.completed} sub="Across all categories" icon={IconCheck} tone="amber" delay={0.14} />
        </div>

        <div className="dashboard-grid-v2">
          {/* ---- Category breakdown chart ---- */}
          <div className="card">
            <h3>Checklist Progress by Category</h3>
            {categoryData.length === 0 ? (
              <p className="hint-text">No checklist data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={categoryData} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12.5, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="completed" stackId="a" fill="#4F46E5" radius={[6, 0, 0, 6]} name="Completed" />
                  <Bar dataKey="remaining" stackId="a" fill="#E2E8F0" radius={[0, 6, 6, 0]} name="Remaining" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* ---- Security score trend ---- */}
          <div className="card">
            <h3>Security Score Trend</h3>
            {scanTrend.length < 2 ? (
              <p className="hint-text">Run at least 2 security scans to see a trend line.{' '}
                <Link to="/security-scan">Run a scan →</Link>
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={scanTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="dashboard-grid">
          <div className="card">
            <h3>Quick Actions</h3>
            <div className="quick-actions-grid">
              <Link to="/documents" className="quick-action-btn"><IconChecklist size={18} /> Generate Privacy Policy</Link>
              <Link to="/widget" className="quick-action-btn"><IconChecklist size={18} /> Set Up Consent Widget</Link>
              <Link to="/security-scan" className="quick-action-btn"><IconRadar size={18} /> Run Security Scan</Link>
              <Link to="/dpo-chat" className="quick-action-btn"><IconChat size={18} /> Chat with DPO</Link>
              <Link to="/billing" className="quick-action-btn"><IconCreditCard size={18} /> Manage Billing</Link>
            </div>
          </div>

          <div className="card alert-card">
            <h3>⏰ Regulatory Deadline</h3>
            <p>DPDPA Phase 2 (Consent Manager framework) becomes active on <b>13 Nov 2026</b>. Stay ahead of it.</p>
          </div>
        </div>
      </div>
    </>
  );
}
