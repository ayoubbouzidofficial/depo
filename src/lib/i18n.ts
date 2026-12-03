import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '../locales/en.json'
import fr from '../locales/fr.json'
import ar from '../locales/ar.json'
import es from '../locales/es.json'
import it from '../locales/it.json'

export const languages = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'ar', name: 'العربية' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
] as const

export type Lang = (typeof languages)[number]['code']

const STORAGE_KEY = 'depo-lang'
const isLang = (v: unknown): v is Lang => languages.some((l) => l.code === v)

function initialLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLang(saved)) return saved
  } catch {
    /* storage blocked: fall through */
  }
  const fromBrowser = navigator.language.slice(0, 2)
  return isLang(fromBrowser) ? fromBrowser : 'en'
}

/** Sets <html lang> and flips the whole layout to right-to-left for Arabic. */
function applyLanguage(lng: string) {
  document.documentElement.lang = lng
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr'
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    /* ignore */
  }
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    ar: { translation: ar },
    es: { translation: es },
    it: { translation: it },
  },
  lng: initialLanguage(),
  fallbackLng: 'en',
  nsSeparator: false, // lets raw server messages containing ":" pass through t() unchanged
  interpolation: { escapeValue: false }, // React already escapes
})

applyLanguage(i18n.language)
i18n.on('languageChanged', applyLanguage)

export default i18n
