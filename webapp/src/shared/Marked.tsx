import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { DieMark } from './Die';
import { Icon } from './Icon';
import styles from './Marked.module.css';
import { MARK, spoken } from './marks';

/** A text of the game, with its costs, its lives and its rolls drawn as signs. */
export function Marked({ children }: { children: string }) {
  // One text, then a kind and a number for each mark, and so on.
  const parts = children.split(MARK);
  return Array.from({ length: Math.ceil(parts.length / 3) }, (_, index) => {
    const [text, kind, count] = parts.slice(index * 3, index * 3 + 3);
    return (
      <Fragment key={index}>
        {text}
        {kind && <Mark kind={kind as 'action' | 'life' | 'die'} count={Number(count)} />}
      </Fragment>
    );
  });
}

function Mark({ kind, count }: { kind: 'action' | 'life' | 'die'; count: number }) {
  const { t } = useTranslation();
  return (
    <span className={styles.mark}>
      {kind === 'die' ? (
        <DieMark face={count} />
      ) : (
        Array.from({ length: count }, (_, index) => <Icon key={index} name={kind} />)
      )}
      <span className={styles.said}>{spoken(`[${kind} ${count}]`, t)}</span>
    </span>
  );
}
