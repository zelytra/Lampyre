import type { Action } from '../protocol/Action';
import type { ActionOption } from '../protocol/ActionOption';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Threat } from '../protocol/Threat';
import type { Cue } from './store';

export const activeExplorer = (view: GameView): Explorer | undefined =>
  view.explorers.find((explorer) => explorer.seat === view.turn.seat);

export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

export const skylightFound = (view: GameView) =>
  view.tiles.some(({ feature }) => feature === 'skylight');

/** What would strike the explorer whose turn it is if the round ended now. */
export const dangersHere = (view: GameView): Threat[] =>
  view.threats.filter(({ seats }) => seats.includes(view.turn.seat));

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
  'clear',
  'whistle',
]);

export function groupOptions(options: ActionOption[]): OptionGroups {
  return {
    unknown: options.filter(({ action }) => UNKNOWN.has(action.type)),
    targeted: options.filter(({ action }) => TARGETED.has(action.type)),
    standing: options.filter(
      ({ action }) =>
        !TARGETED.has(action.type) &&
        !UNKNOWN.has(action.type) &&
        action.type !== 'endTurn' &&
        action.type !== 'place',
    ),
    end: options.find(({ action }) => action.type === 'endTurn'),
  };
}
