import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { STORAGE_KEYS } from '@/config/constants';
import en from './en.json';
import hi from './hi.json';

function readStoredLanguage(): 'en' | 'hi' {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    return saved === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
  },
  lng: typeof window !== 'undefined' ? readStoredLanguage() : 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
