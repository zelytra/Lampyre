import type { TFunction } from 'i18next';

/** What a text writes between brackets, `[action 2]`, to be shown as signs. */
export const MARK = /\[(action|life|die) (\d)\]/;

/** The same text in words alone, for a screen reader. */
export const spoken = (text: string, t: TFunction) =>
  text.replace(new RegExp(MARK, 'g'), (_, kind, count) =>
    t(`mark.${kind}`, { count: Number(count) }),
  );
