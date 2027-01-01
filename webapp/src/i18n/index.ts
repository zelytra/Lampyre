import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import fr from './locales/fr.json';

const LANGUAGES = ['fr', 'en'] as const;

const preferred = () =>
  navigator.languages
    .map((tag) => tag.slice(0, 2))
    .find((tag) => (LANGUAGES as readonly string[]).includes(tag)) ?? 'fr';

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: preferred(),
  fallbackLng: 'fr',
  // React escapes what it renders.
  interpolation: { escapeValue: false },
});

const announce = (language: string) => {
  document.documentElement.lang = language;
};
announce(i18n.language);
i18n.on('languageChanged', announce);

export { i18n };
