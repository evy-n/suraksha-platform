// =====================================================================
// PUBLIC HOMEPAGE — redesigned
// Path: /
// Hero ka signature element: rotating 3D Compliance Seal (SealMedallion).
// Orchestrated page-load animation (staggered hero text) + scroll-reveal
// on feature cards, via framer-motion. Respects prefers-reduced-motion
// (handled centrally in index.css).
// =====================================================================
import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import PublicNavbar from '../components/PublicNavbar';
import SealMedallion from '../components/SealMedallion';
import { useLanguage } from '../context/LanguageContext';
import { IconChecklist, IconDocument, IconCookie, IconRadar, IconAlertTriangle, IconChat } from '../components/icons';

const FEATURES = [
  { icon: IconChecklist, title: 'Auto-Generated Checklist', desc: 'Sector ke hisaab se apna DPDPA compliance checklist turant paayein — kya karna hai, order mein.' },
  { icon: IconDocument, title: 'Privacy Policy in Minutes', desc: 'Auto-fill hoti hui, DPDPA-aligned Privacy Policy PDF instantly generate karein.' },
  { icon: IconCookie, title: 'Consent Widget That Works', desc: 'Ek line code paste karein — banner, consent capture, sab live chalta hai, decorative nahi.' },
  { icon: IconRadar, title: '7-Point Security Scanner', desc: 'HTTPS, SSL, email security, exposed files — real scan, real result, koi random score nahi.' },
  { icon: IconAlertTriangle, title: 'Breach Response Tracker', desc: '72-hour DPDPA reporting deadline ka live countdown, jab bhi chahiye.' },
  { icon: IconChat, title: 'DPO Chat, On Demand', desc: 'Fractional Data Protection Officer se seedha, real-time baat karein.' },
];

const TRUST_STATS = [
  { value: '₹250 Cr', label: 'Max DPDPA penalty — why this matters' },
  { value: '72 hrs', label: 'Breach reporting deadline you must hit' },
  { value: '₹999', label: 'Starting price, per month' },
  { value: '13 Nov', label: 'Phase 2 deadline, 2026' },
];

const heroTextVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: (i) => ({ opacity: 1, y: 0, transition: { delay: i * 0.09, duration: 0.55, ease: [0.22, 1, 0.36, 1] } }),
};

export default function Home() {
  const { t } = useLanguage();

  return (
    <>
      <PublicNavbar />

      <section className="hero">
        <div className="hero-copy">
          <motion.span className="hero-eyebrow" custom={0} initial="hidden" animate="visible" variants={heroTextVariants}>
            ● Built for Indian MSMEs
          </motion.span>

          <motion.h1 custom={1} initial="hidden" animate="visible" variants={heroTextVariants}>
            Prove your business is <span className="hero-accent">protected</span> — before anyone has to ask.
          </motion.h1>

          <motion.p className="hero-subtitle" custom={2} initial="hidden" animate="visible" variants={heroTextVariants}>
            SuRaksha turns India's new data law into a five-minute checklist, a live security scanner,
            and a document your biggest client will actually accept — starting at ₹999 a month.
          </motion.p>

          <motion.div className="hero-cta" custom={3} initial="hidden" animate="visible" variants={heroTextVariants}>
            <Link to="/signup" className="btn-primary btn-hero">{t('hero_cta_primary')}</Link>
            <Link to="/compliance-checker" className="btn-secondary btn-hero">{t('hero_cta_secondary')}</Link>
          </motion.div>

          <motion.p className="hero-deadline" custom={4} initial="hidden" animate="visible" variants={heroTextVariants}>
            {t('hero_deadline')}
          </motion.p>
        </div>

        <motion.div
          className="hero-visual"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        >
          <SealMedallion size={260} />
        </motion.div>
      </section>

      <section style={{ padding: '10px 48px 0' }}>
        <span className="section-eyebrow">What you get</span>
        <h2 className="section-title">Everything a real compliance team would do — without hiring one.</h2>
      </section>

      <section className="features-grid">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            className="feature-card"
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5, delay: (i % 3) * 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="feature-icon"><f.icon size={22} /></div>
            <h3>{f.title}</h3>
            <p>{f.desc}</p>
          </motion.div>
        ))}
      </section>

      <section className="trust-band">
        <div className="trust-band-title">Why it matters, in numbers</div>
        <div className="trust-stats">
          {TRUST_STATS.map((s) => (
            <div key={s.label}>
              <div className="trust-stat-value">{s.value}</div>
              <div className="trust-stat-label">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="cta-band">
        <h2>{t('cta_band_title')}</h2>
        <Link to="/compliance-checker" className="btn-primary btn-hero">{t('cta_band_button')}</Link>
      </section>

      <footer className="public-footer">
        <p>🛡️ SuRaksha — MSME Compliance + Security Platform</p>
      </footer>
    </>
  );
}
