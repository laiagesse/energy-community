import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ca from "./locales/ca.json";
import es from "./locales/es.json";

export const LANGUAGE_STORAGE_KEY = "community-twin-language";

export const SUPPORTED_LANGUAGES = [
  { code: "ca", short: "CA", label: "Català", locale: "ca-ES" },
  { code: "en", short: "EN", label: "English", locale: "en-GB" },
  { code: "es", short: "ES", label: "Español", locale: "es-ES" },
];

export function normalizeLanguage(raw) {
  const value = String(raw || "").trim().toLowerCase();
  if (value.startsWith("ca")) return "ca";
  if (value.startsWith("es")) return "es";
  return "en";
}

export function getIntlLocale(lang) {
  const code = normalizeLanguage(lang || i18n.language);
  return SUPPORTED_LANGUAGES.find((item) => item.code === code)?.locale || "en-GB";
}

function getInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved) return normalizeLanguage(saved);
  } catch {
    // Ignore storage errors
  }
  return "en";
}

const initialLanguage = getInitialLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ca: { translation: ca },
    es: { translation: es },
  },
  lng: initialLanguage,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== "undefined") {
  document.documentElement.lang = initialLanguage;
}

i18n.on("languageChanged", (lng) => {
  const code = normalizeLanguage(lng);
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, code.toUpperCase());
  } catch {
    // Ignore storage errors
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = code;
  }
});

export default i18n;
