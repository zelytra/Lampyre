import type { Action } from '../protocol/Action';
import type { ActionOption } from '../protocol/ActionOption';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Threat } from '../protocol/Threat';
import type { Cue } from './store';

/** Who acts now: whoever got the leader's order, else the explorer whose turn it is. */
export const activeSeat = ({ turn }: GameView): number => turn.ordered ?? turn.seat;

export const activeExplorer = (view: GameView): Explorer | undefined =>
  view.explorers.find((explorer) => explorer.seat === activeSeat(view));

export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

export const skylightFound = (view: GameView) =>
  view.tiles.some(({ feature }) => feature === 'skylight');

/** What would strike whoever acts if the round ended now. */
export const dangersHere = (view: GameView): Threat[] =>
  view.threats.filter(({ seats }) => seats.includes(activeSeat(view)));

export type Phase = 'act' | 'hunt' | 'danger';

/** The phase of the round the events on stage belong to. */
export function phaseOf(journal: Cue[]): Phase {
  const since = journal.slice(journal.findLastIndex(({ event }) => event.type === 'turnStarted'));
  const has = (...types: Cue['event']['type'][]) =>
    since.some(({ event }) => types.includes(event.type));
  if (has('echoDrawn')) return 'danger';
  return has('prowlerMoved', 'prowlerLeft') ? 'hunt' : 'act';
}

export interface OptionGroups {
  /** Towards the rooms nobody has seen yet. */
  unknown: ActionOption[];
  /** Chosen on the board: a way, a rubble heap, a prowler. */
  targeted: ActionOption[];
  /** Done where the explorer stands. */
  standing: ActionOption[];
  end: ActionOption | undefined;
}

const UNKNOWN: ReadonlySet<Action['type']> = new Set(['explore', 'reveal']);
const TARGETED: ReadonlySet<Action['type']> = new Set([
  'move',
  'swim',
  'squeeze',
  'run',
  'sprint',
  'surface',
  'clear',
  'repel',
]);
/** What there is to say when nothing more is worth doing. */
const ENDING: ReadonlySet<Action['type']> = new Set(['endTurn', 'decline']);
/** Chosen with a room in hand, in a panel of their own. */
const IN_HAND: ReadonlySet<Action['type']> = new Set(['place', 'redraw']);

export function groupOptions(options: ActionOption[]): OptionGroups {
  return {
    unknown: options.filter(({ action }) => UNKNOWN.has(action.type)),
    targeted: options.filter(({ action }) => TARGETED.has(action.type)),
    standing: options.filter(
      ({ action }) =>
        !TARGETED.has(action.type) &&
        !UNKNOWN.has(action.type) &&
        !ENDING.has(action.type) &&
        !IN_HAND.has(action.type),
    ),
    end: options.find(({ action }) => ENDING.has(action.type)),
  };
}
