import { useTranslation } from 'react-i18next';
import { tileAt } from '../../game/grid';
import {
  activeExplorer,
  dangersHere,
  groupOptions,
  phaseOf,
  sameAction,
} from '../../game/selectors';
import type { Cue } from '../../game/store';
import type { Action } from '../../protocol/Action';
import type { ActionOption } from '../../protocol/ActionOption';
import type { GameView } from '../../protocol/GameView';
import type { Lobby } from '../../protocol/Lobby';
import { Button } from '../../shared/Button';
import { CaveArt } from '../../shared/CaveArt';
import { Icon } from '../../shared/Icon';
import { ACTION_ICON, FEATURE_ICON, type IconName } from '../../shared/icons';
import { Marked } from '../../shared/Marked';
import { Pawn } from '../../shared/Pawn';
import { ROLE_COLOR } from '../../shared/roleColor';
import { ROLES } from '../../shared/roles';
import { PrintedRoom } from '../../shared/PrintedRoom';
import { seedOf } from '../../scene/layout';
import { Breaks } from './Breaks';
import styles from './TurnPanel.module.css';
import { useActionLabel } from './useActionLabel';
import { useExplorerName } from './useExplorerName';

interface TurnPanelProps {
  view: GameView;
  mine: boolean;
  busy: boolean;
  journal: Cue[];
  lobby: Lobby;
  onAct: (action: Action) => void;
  onSkip: () => void;
}

export function TurnPanel({ view, mine, busy, journal, lobby, onAct, onSkip }: TurnPanelProps) {
  const { t } = useTranslation();
  const label = useActionLabel(view);
  const nameOf = useExplorerName(view);
  const me = activeExplorer(view);
  if (!me) return null;

  const phase = busy ? phaseOf(journal) : 'act';
  const playable = mine && !busy;
  const { unknown, targeted, standing, end } = groupOptions(view.options);
  // One thing shines at a time: the advice, unless there is nothing left to do but end the turn.
  const ending = !view.advice || (end !== undefined && sameAction(view.advice.action, end.action));
  const here = tileAt(view.tiles, me.pos);
  const absent = lobby.players.find(({ seat }) => seat === me.player)?.connected === false;
  const several = view.explorers.some(
    ({ seat, player }) => player === me.player && seat !== me.seat,
  );
  const name = nameOf(me.seat);
  const ordered = view.turn.ordered !== null;
  // An order is worth one action, and takes none of the leader's.
  const actions = ordered ? 1 : view.turn.actions;

  const title = () => {
    if (phase !== 'act') return t(`turn.${phase}`);
    if (ordered) return t(mine ? 'turn.orderForYou' : 'turn.orderFor', { name });
    if (!mine) return t('turn.theirs', { name });
    return several ? t('turn.yoursAs', { name }) : t('turn.yours');
  };
  const iconOf = (action: Action): IconName | undefined => {
    if (action.type !== 'move') return ACTION_ICON[action.type];
    return FEATURE_ICON[tileAt(view.tiles, action.to)?.feature ?? 'gallery'];
  };
  const button = (option: ActionOption) => (
    <ActionButton
      key={JSON.stringify(option.action)}
      option={option}
      label={label(option.action)}
      icon={iconOf(option.action)}
      advised={playable && view.advice !== null && sameAction(view.advice.action, option.action)}
      playable={playable}
      onAct={onAct}
    />
  );

  return (
    <section className={styles.panel} aria-labelledby="turn">
      <header className={styles.header}>
        <CaveArt
          tint={ROLE_COLOR[me.role]}
          seed={ROLES.indexOf(me.role) + 3}
          className={styles.cave}
        />
        <Pawn role={me.role} className={styles.pawn} />
        <div>
          <h2 id="turn" className={styles.title} aria-live="polite">
            {title()}
          </h2>
          <p className={styles.talent}>
            <Marked>{t(`role.${me.role}.about`)}</Marked>
          </p>
        </div>
      </header>

      <ol className={styles.steps} aria-label={t('turn.round', { round: view.turn.round })}>
        {(['act', 'hunt', 'danger'] as const).map((step) => (
          <li key={step} aria-current={step === phase ? 'step' : undefined}>
            {t(`turn.steps.${step}`)}
          </li>
        ))}
      </ol>

      {absent && !busy && (
        <Button look="primary" onClick={onSkip}>
          {t('turn.skip', { name })}
        </Button>
      )}

      {playable && view.advice && !ending && (
        <div className={styles.advice}>
          <p>
            <strong>{t('advice.title')}</strong>
            {t(`advice.${view.advice.reason}`)}
          </p>
          <Button look="primary" onClick={() => view.advice && onAct(view.advice.action)}>
            {t('advice.follow')}
          </Button>
        </div>
      )}

      <p className={styles.actions}>
        <span className={styles.clocks}>
          {Array.from({ length: Math.max(ordered ? 1 : 2, actions) }, (_, index) => (
            <Icon key={index} name="action" spent={index >= actions} />
          ))}
        </span>
        {t('turn.actions', { count: actions })}
      </p>

      {mine && unknown.length > 0 && (
        <div className={styles.group}>
          <h3>{t('turn.unknown')}</h3>
          <div className={styles.hand}>{unknown.map(button)}</div>
        </div>
      )}
      {mine && targeted.length > 0 && (
        <div className={styles.group}>
          <h3>{t('turn.around')}</h3>
          <div className={styles.hand}>{targeted.map(button)}</div>
        </div>
      )}
      <div className={styles.group}>
        <h3>{t('turn.here')}</h3>
        {here && (
          <div className={styles.here}>
            <PrintedRoom {...here} seed={seedOf(here.pos)} />
            <p>
              <strong>{t(`feature.${here.feature}.name`)}</strong>
              <Marked>{t(`feature.${here.feature}.about`)}</Marked> <Breaks faces={here.breaks} />
            </p>
          </div>
        )}
        {mine && standing.length > 0 && <div className={styles.hand}>{standing.map(button)}</div>}
      </div>

      {end && (
        <div className={styles.end}>
          <Warnings view={view} check={end.check} />
          {mine && (
            <Button
              look={ending ? 'primary' : 'plain'}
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

/** What the explorer whose turn it is should know before they stop here. */
function Warnings({ view, check }: { view: GameView; check: number | null }) {
  const { t } = useTranslation();
  const dangers = dangersHere(view);
  const feared = dangers.find(({ certain }) => !certain);
  const { pos, status } = activeExplorer(view)!;
  const out = tileAt(view.tiles, pos)?.feature === 'skylight';
  const warnings = [
    check !== null && t('turn.exerted', { check }),
    dangers.some(({ certain }) => certain) && t('turn.hunted'),
    feared && t('turn.dangerHere', { echo: t(`echo.${feared.echo}.name`) }),
    !out && view.cardsLeft === 0 && t(view.card?.echo === 'dark' ? 'turn.dark' : 'turn.darkNext'),
  ].filter((warning) => typeof warning === 'string');
  const calm = status === 'diving' ? 'turn.safeUnder' : 'turn.safe';
  if (warnings.length === 0) return <p>{t(out ? 'feature.skylight.about' : calm)}</p>;
  return warnings.map((warning) => (
    <p key={warning} data-danger="true">
      {warning}
    </p>
  ));
}

interface ActionButtonProps {
  option: ActionOption;
  label: string;
  icon: IconName | undefined;
  advised: boolean;
  playable: boolean;
  onAct: (action: Action) => void;
}

/**
 * An action is a card of the hand: its sign and its cost in the corners, what it does in the middle.
 * A refused action stays in reach of the keyboard and of screen readers, with its reason:
 * `disabled` would hide the very thing a new player needs to read.
 */
function ActionButton({ option, label, icon, advised, playable, onAct }: ActionButtonProps) {
  const { t } = useTranslation();
  const { action, blocked, cost, risk, check } = option;
  const refused = blocked !== null || !playable;
  const danger = risk ?? (action.type === 'exert' ? 'exertion' : null);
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
      {icon && <Icon name={icon} />}
      <span className={styles.label}>{label}</span>
      <span className={styles.cost}>
        <Marked>{t('turn.cost', { count: cost })}</Marked>
      </span>
      {blocked && <span className={styles.why}>{t(`block.${blocked}`)}</span>}
      {danger && !blocked && (
        <span className={styles.risk}>
          <Marked>{t(`risk.${danger}`)}</Marked>
        </span>
      )}
      {check !== null && !blocked && (
        <span className={styles.why}>
          <Marked>{t('turn.check', { check })}</Marked>
        </span>
      )}
      {action.type === 'hide' && check === null && !blocked && (
        <span className={styles.why}>{t('turn.sure')}</span>
      )}
    </button>
  );
}
