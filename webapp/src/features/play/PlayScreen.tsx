import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { activeExplorer } from '../../game/selectors';
import { useGame } from '../../game/store';
import { tileAt } from '../../game/grid';
import type { Action } from '../../protocol/Action';
import type { Cell } from '../../protocol/Cell';
import { Board } from '../../scene/Board';
import { Button } from '../../shared/Button';
import { HelpDialog } from '../../shared/HelpDialog';
import { IconButton } from '../../shared/IconButton';
import { Toast } from '../../shared/Toast';
import { BoardBoundary } from './BoardBoundary';
import { Crew } from './Crew';
import { DangerDeck } from './DangerDeck';
import { EndScreen } from './EndScreen';
import { Journal } from './Journal';
import styles from './PlayScreen.module.css';
import { Reveal } from './Reveal';
import { RoomNote } from './RoomNote';
import { RoomPanel } from './RoomPanel';
import { RoomStack } from './RoomStack';
import { StatusBar } from './StatusBar';
import { TurnPanel } from './TurnPanel';
import { UnknownChoice } from './UnknownChoice';
import { useOpening } from './useOpening';
import { useExplorerName } from './useExplorerName';
import { useRoomChoice, wrap } from './useRoomChoice';

const HELP_SEEN = 'lampyre:help-seen';

export default function PlayScreen() {
  const { t } = useTranslation();
  const { shown: view, seat, lobby, cue, journal, held, busy, act, send } = useGame();
  const [help, setHelp] = useState(() => localStorage.getItem(HELP_SEEN) === null);
  const [recenter, setRecenter] = useState(0);
  /** The unknown room the player has pressed, until they say what to do with it. */
  const [asked, setAsked] = useState<Cell | null>(null);
  /** The one the room in hand was drawn for. */
  const [pressed, setPressed] = useState<Cell | null>(null);
  /** The room the mouse rests on, or that a finger has asked about. */
  const [inspected, setInspected] = useState<Cell | null>(null);
  const note = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const active = view && activeExplorer(view);
  const mine = active?.player === seat;
  const pending = view?.pending ?? null;
  const choice = useRoomChoice(pending, view?.advice ?? null, pressed, mine ? null : held);
  const { offer, at, turns } = choice;
  const nameOf = useExplorerName(view ?? { explorers: [] });
  const { setting, skip, onShown } = useOpening();

  // A new turn is read from the top of the panel, wherever the last one was scrolled to.
  useEffect(() => {
    panel.current?.scrollTo?.({ top: 0 });
  }, [active?.seat]);

  const playable = mine && !busy && !view?.outcome;
  useEffect(() => {
    if (!playable || !pending || !at) return;
    send({ type: 'hold', hold: { offer, at, rotation: wrap(turns) } });
  }, [playable, pending, offer, at, turns, send]);

  if (!view || !lobby || !active) return null;
  const told = inspected && tileAt(view.tiles, inspected);

  const play = (action: Action, at: Cell | null = null) => {
    setAsked(null);
    setInspected(null);
    setPressed(at);
    act(action);
  };
  const closeHelp = () => {
    localStorage.setItem(HELP_SEEN, 'yes');
    setHelp(false);
  };

  return (
    // A finger leaves the note of a room behind it: the next press, wherever it is, puts it away.
    <div className={styles.screen} onPointerDownCapture={() => setInspected(null)}>
      <StatusBar view={view}>
        <IconButton
          label={t('board.recenter')}
          path="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 10v4M10 12h4"
          onClick={() => setRecenter((count) => count + 1)}
        />
        <IconButton
          label={t('board.help')}
          path="M8.5 9a3.5 3.5 0 1 1 5.2 3.1c-1.2.7-1.7 1.3-1.7 2.7M12 18.5v.01"
          onClick={() => setHelp(true)}
        />
      </StatusBar>

      <div className={styles.board}>
        <div className={styles.picture} role="img" aria-label={t('board.label')}>
          <BoardBoundary fallback={<NoBoard onShown={skip} />}>
            <Board
              view={view}
              cue={cue}
              playable={playable}
              choice={choice}
              asked={asked}
              recenter={recenter}
              onAct={play}
              onAsk={setAsked}
              onTurnRoom={playable && !choice.fixed ? () => choice.turn(1) : undefined}
              inspected={inspected}
              note={note}
              onInspect={setInspected}
              setting={setting}
              onShown={onShown}
            />
          </BoardBoundary>
        </div>
        {setting ? (
          <>
            <p role="status" className={styles.told}>
              {t('board.setup')}
            </p>
            <Button className={styles.skip} onClick={skip}>
              {t('board.skip')}
            </Button>
          </>
        ) : (
          <>
            <DangerDeck view={view} cue={cue} />
            <RoomStack view={view} />
            {told && <RoomNote ref={note} tile={told} spores={view.spores} />}
          </>
        )}
        <Reveal view={view} cue={cue} />
        {asked && playable && !view.pending && (
          <UnknownChoice
            view={view}
            onChoose={(action) => play(action, asked)}
            onClose={() => setAsked(null)}
          />
        )}
      </div>

      <div className={styles.panels} ref={panel}>
        <main className={styles.turn}>
          {view.pending ? (
            <RoomPanel
              pending={view.pending}
              from={active.pos}
              choice={choice}
              playable={playable}
              player={nameOf(active.seat)}
              redraw={view.options.find(({ action }) => action.type === 'redraw')}
              redraws={view.redraws}
              refuse={view.advice?.reason === 'drawAgain'}
              onAct={(action) => play(action, pressed)}
            />
          ) : (
            <TurnPanel
              view={view}
              mine={mine}
              busy={busy}
              journal={journal}
              lobby={lobby}
              onAct={play}
              onSkip={() => send({ type: 'skipAbsent' })}
            />
          )}
        </main>
        <aside className={styles.side}>
          <Crew view={view} lobby={lobby} you={seat} />
          {/* What is on stage is told once it is over: the die has to stop first. */}
          <Journal entries={cue ? journal.slice(0, -1) : journal} view={view} />
        </aside>
      </div>

      {view.outcome && !busy && (
        <EndScreen
          outcome={view.outcome}
          explorers={view.explorers}
          rounds={view.turn.round}
          isHost={seat === lobby.host}
          onAgain={() => send({ type: 'playAgain' })}
        />
      )}
      {help && !setting && <HelpDialog onClose={closeHelp} />}
      <Toast />
    </div>
  );
}

/** Without 3D the game is played from the panel, and there is no opening to wait for. */
function NoBoard({ onShown }: { onShown: () => void }) {
  const { t } = useTranslation();
  useEffect(onShown, [onShown]);
  return <p className={styles.noWebgl}>{t('board.noWebgl')}</p>;
}
