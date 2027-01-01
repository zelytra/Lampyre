import { useTranslation } from 'react-i18next';

/** "Ada, Bob et Cléo", in the language of the interface. */
export function useNameList() {
  const { i18n } = useTranslation();
  return (names: string[]) => new Intl.ListFormat(i18n.language).format(names);
}
