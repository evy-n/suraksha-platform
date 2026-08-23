// =====================================================================
// LANGUAGE SWITCHER
// Ab 8 languages hain, isliye simple 2-button toggle ki jagah ek proper
// dropdown hai — har language apne native script mein dikhta hai.
// =====================================================================
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { LANGUAGES } from '../i18n/translations';
import { IconChevronDown } from './icons';

export default function LanguageSwitcher() {
  const { language, changeLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const current = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  return (
    <div className="nav-dropdown" ref={ref}>
      <button type="button" className="nav-dropdown-trigger" onClick={() => setOpen((o) => !o)}>
        {current.native} <IconChevronDown size={13} className="nav-dropdown-caret" />
      </button>
      {open && (
        <div className="nav-dropdown-menu">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              className={`nav-dropdown-link lang-option ${lang.code === language ? 'lang-option-active' : ''}`}
              onClick={() => { changeLanguage(lang.code); setOpen(false); }}
            >
              {lang.native} <span className="lang-option-en">{lang.code !== 'en' && lang.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
