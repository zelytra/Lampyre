import { useTranslation } from 'react-i18next';
import { tileAt } from '../../game/grid';
import { activeExplorer, dangersHere, groupOptions, sameAction } from '../../game/selectors';
import type { Cue } from '../../game/store';
import type { Action } from '../../protocol/Action';
import type { ActionOption } from '../../protocol/ActionOption';
import type { GameView } from '../../protocol/GameView';
import type { Lobby } from '../../protocol/Lobby';
import { Button } from '../../shared/Button';
import { RoleBadge } from '../../shared/RoleBadge';
import { useNameList } from '../../shared/useNameList';
import styles from './TurnPanel.module.css';
import { useActionLabel } from './useActionLabel';

interface TurnPanelProps {
  view: GameView;
  mine: boolean;
  busy: boolean;
  journal: Cue[];
  lobby: Lobby;
  onAct: (action: Action) => void;
  onSkip: () => void;
}

/** Whether the events on stage are the pit's: an echo was drawn since the turn began. */
function pitIsAnswering(journal: Cue[]): boolean {
  const last = journal.findLast(
    ({ event }) => event.type === 'echoDrawn' || event.type === 'turnStarted',
  );
  return last?.event.type === 'echoDrawn';
}

export function TurnPanel({ view, mine, busy, journal, lobby, onAct, onSkip }: TurnPanelProps) {
  const { t } = useTranslation();
  const label = useActionLabel(view);
  const list = useNameList();
  const me = activeExplorer(view);
  if (!me) return null;

  const answering = busy && pitIsAnswering(journal);
  const playable = mine && !busy;
  const { unknown, targeted, standing, end } = groupOptions(view.options);
  const here = tileAt(view.tiles, me.pos);
  const dangers = dangersHere(view);
  const absent = lobby.players.find(({ seat }) => seat === me.seat)?.connected === false;
  const step = answering ? 'answer' : view.turn.actions > 0 ? 'act' : 'end';

  const button = (option: ActionOption) => (
    <ActionButton
      key={JSON.stringify(option.action)}
      option={option}
      label={label(option.action)}
      advised={playable && view.advice !== null && sameAction(view.advice.action, option.action)}
      playable={playable}
      onAct={onAct}
    />
  );

  return (
    <section className={styles.panel} aria-labelledby="turn">
      <header className={styles.header}>
        <RoleBadge role={me.role} />
        <div>
          <h2 id="turn" aria-live="polite">
            {answering
              ? t('turn.pit')
              : mine
                ? t('turn.yours')
                : t('turn.theirs', { name: me.name })}
          </h2>
          <p className={styles.talent}>{t(`role.${me.role}.about`)}</p>
        </div>
      </header>

      <ol className={styles.steps}>
        {(['act', 'end', 'answer'] as const).map((name) => (
          <li key={name} aria-current={name === step ? 'step' : undefined}>
            {t(`turn.steps.${name}`)}
          </li>
        ))}
      </ol>

      {absent && !busy && (
        <Button look="primary" onClick={onSkip}>
          {t('turn.skip', { name: me.name })}
        </Button>
      )}

      {playable && view.advice && (
        <div className={styles.advice}>
          <p>
            <strong>{t('advice.title')}</strong>
            {t(`advice.${view.advice.reason}`)}
          </p>
          <Button onClick={() => view.advice && onAct(view.advice.action)}>
            {t('advice.follow')}
          </Button>
        </div>
      )}

      <p className={styles.actions}>
        <span className={styles.pips} aria-hidden="true">
          {Array.from({ length: Math.max(2, view.turn.actions) }, (_, index) => (
            <span key={index} data-left={index < view.turn.actions} />
          ))}
        </span>
        {t('turn.actions', { count: view.turn.actions })}
      </p>

      {mine && unknown.length > 0 && (
        <div className={styles.group}>
          <h3>{t('turn.unknown')}</h3>
          <div className={styles.pairs}>{unknown.map(button)}</div>
        </div>
      )}
      {mine && targeted.length > 0 && (
        <div className={styles.group}>
          <h3>{t('turn.around')}</h3>
          {targeted.map(button)}
        </div>
      )}
      <div className={styles.group}>
        <h3>{t('turn.here')}</h3>
        {here && (
          <p className={styles.here}>
            <strong>{t(`feature.${here.feature}.name`)}</strong>
            {here.burning ? t('turn.burning') : t(`feature.${here.feature}.about`)}
          </p>
        )}
        {mine && standing.map(button)}
      </div>

      {end && (
        <div className={styles.end}>
          <p data-danger={dangers.length > 0}>
            {t(`turn.${dangers.length > 0 ? 'danger' : 'safe'}${mine ? '' : 'Theirs'}`, {
              echoes: list(dangers.map((echo) => t(`echo.${echo}.name`))),
              name: me.name,
            })}
          </p>
          {mine && (
            <Button
              look="primary"
              disabled={!playable || end.blocked !== null}
              onClick={() => onAct(end.action)}
            >
              {label(end.action)}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

interface ActionButtonProps {
  option: ActionOption;
  label: string;
  advised: boolean;
  playable: boolean;
  onAct: (action: Action) => void;
}

/**
 * A refused action stays in reach of the keyboard and of screen readers, with its reason:
 * `disabled` would hide the very thing a new player needs to read.
 */
function ActionButton({ option, label, advised, playable, onAct }: ActionButtonProps) {
  const { t } = useTranslation();
  const { action, blocked, cost, risk } = option;
  const refused = blocked !== null || !playable;
  return (
    <button
      type="button"
      className={styles.action}
      aria-disabled={refused}
      data-advised={advised}
      onClick={() => {
        if (!refused) onAct(action);
      }}
    >
      <span className={styles.label}>{label}</span>
      <span className={styles.cost}>{t('turn.cost', { count: cost })}</span>
      {blocked && <span className={styles.why}>{t(`block.${blocked}`)}</span>}
      {risk && !blocked && <span className={styles.risk}>{t(`turn.${risk}`)}</span>}
    </button>
  );
}
