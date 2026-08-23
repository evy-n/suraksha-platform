// =====================================================================
// PUBLIC NAVBAR
// Marketing pages ke liye — custom Logo mark, language switcher (8
// languages), aur login/signup CTA.
// =====================================================================
import React from 'react';
import { Link } from 'react-router-dom';
import Logo from './Logo';
import LanguageSwitcher from './LanguageSwitcher';
import { useLanguage } from '../context/LanguageContext';

export default function PublicNavbar() {
  const { t } = useLanguage();

  return (
    <nav className="public-navbar">
      <Link to="/" style={{ textDecoration: 'none' }}>
        <Logo size={34} withWordmark />
      </Link>
      <div className="public-navbar-links">
        <Link to="/pricing">{t('nav_pricing')}</Link>
        <Link to="/compliance-checker">{t('nav_compliance_check')}</Link>
        <Link to="/login">{t('nav_login')}</Link>
        <Link to="/signup" className="btn-primary btn-nav-cta">{t('nav_get_started')}</Link>
        <LanguageSwitcher />
      </div>
    </nav>
  );
}
