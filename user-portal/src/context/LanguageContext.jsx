// =====================================================================
// LANGUAGE CONTEXT
// Poori app mein "current language" state yahan se manage hoti hai.
// useLanguage() hook se koi bhi component t('key') call karke translated
// string paa sakta hai.
// =====================================================================
import React, { createContext, useContext, useState } from 'react';
import { translations } from '../i18n/translations';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(localStorage.getItem('suraksha_lang') || 'en');

  function changeLanguage(lang) {
    setLanguage(lang);
    localStorage.setItem('suraksha_lang', lang);
  }

  function t(key) {
    return translations[language]?.[key] || translations.en[key] || key;
  }

  return (
    <LanguageContext.Provider value={{ language, changeLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
