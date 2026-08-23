// =====================================================================
// NAVBAR
// Top navigation — sabhi logged-in pages pe dikhta hai. Custom Logo,
// icon-led grouped dropdowns ("Tools", "Account") — professional aur
// scalable, emoji nahi.
// =====================================================================
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import LanguageSwitcher from './LanguageSwitcher';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  IconGrid, IconChecklist, IconRadar, IconChat, IconChevronDown,
  IconDocument, IconCookie, IconUserShield, IconAlertTriangle, IconMap,
  IconClipboardCheck, IconGraduationCap, IconUsers, IconHeadset,
  IconCreditCard, IconBell, IconSettings, IconLogout,
} from './icons';

function NavDropdown({ label, items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="nav-dropdown" ref={ref}>
      <button type="button" className="nav-dropdown-trigger" onClick={() => setOpen((o) => !o)}>
        {label} <IconChevronDown size={13} className="nav-dropdown-caret" />
      </button>
      {open && (
        <div className="nav-dropdown-menu">
          {items.map((item) => (
            <Link key={item.to} to={item.to} className="nav-dropdown-link" onClick={() => setOpen(false)}>
              <item.icon size={16} />
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const { user, company, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  const toolsItems = [
    { to: '/documents', label: t('nav_documents'), icon: IconDocument },
    { to: '/widget', label: t('nav_widget'), icon: IconCookie },
    { to: '/data-rights', label: t('nav_data_rights'), icon: IconUserShield },
    { to: '/breach-reports', label: t('nav_breach'), icon: IconAlertTriangle },
    { to: '/data-mapping', label: t('nav_data_mapping'), icon: IconMap },
    { to: '/vendor-questionnaire', label: t('nav_vendor'), icon: IconClipboardCheck },
    { to: '/training', label: t('nav_training'), icon: IconGraduationCap },
  ];

  const accountItems = [
    { to: '/profile', label: t('nav_profile'), icon: IconUsers },
    { to: '/team', label: t('nav_team'), icon: IconUsers },
    { to: '/support', label: t('nav_support'), icon: IconHeadset },
    { to: '/billing', label: t('nav_billing'), icon: IconCreditCard },
    { to: '/notification-settings', label: t('nav_notifications'), icon: IconBell },
    { to: '/settings', label: t('nav_settings'), icon: IconSettings },
  ];

  return (
    <nav className="navbar">
      <Link to="/dashboard" style={{ textDecoration: 'none' }}>
        <Logo size={30} withWordmark />
      </Link>
      <div className="navbar-links">
        <Link to="/dashboard"><IconGrid size={15} className="nav-inline-icon" />{t('nav_dashboard')}</Link>
        <Link to="/checklist"><IconChecklist size={15} className="nav-inline-icon" />{t('nav_checklist')}</Link>
        <Link to="/security-scan"><IconRadar size={15} className="nav-inline-icon" />{t('nav_security')}</Link>
        <Link to="/dpo-chat"><IconChat size={15} className="nav-inline-icon" />{t('nav_dpo_chat')}</Link>
        <NavDropdown label="Tools" items={toolsItems} />
        <NavDropdown label="Account" items={accountItems} />
      </div>
      <div className="navbar-user">
        <LanguageSwitcher />
        <span>{company?.name || user?.name}</span>
        <button onClick={handleLogout} className="btn-secondary"><IconLogout size={14} className="nav-inline-icon" />{t('nav_logout')}</button>
      </div>
    </nav>
  );
}
