import { i18n } from '.';
import en from './locales/guide.en.json';
import fr from './locales/guide.fr.json';

/** The texts of the tutorial come with it: whoever never opens it does not download them. */
export const GUIDE = 'guide';

i18n.addResourceBundle('fr', GUIDE, fr);
i18n.addResourceBundle('en', GUIDE, en);
