import type { Action } from '../protocol/Action';
import type { ActionOption } from '../protocol/ActionOption';
import type { Echo } from '../protocol/Echo';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import { connectedTiles, sameCell } from './grid';

export const activeExplorer = (view: GameView): Explorer | undefined =>
  view.explorers.find((explorer) => explorer.seat === view.turn.seat);

export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

/** Whether the explorer whose turn it is spends no breath to `echo`, thanks to their role. */
const isImmune = ({ role }: Explorer, echo: Echo) =>
  (role === 'dowser' && echo === 'flood') || (role === 'herbalist' && echo === 'spores');

/** The echoes that would cost breath to the explorer whose turn it is, where they stand. */
export function dangersHere(view: GameView): Echo[] {
  const me = activeExplorer(view);
  if (!me) return [];
  const reach = connectedTiles(view.tiles, me.pos).map((tile) => tile.pos);
  const dangers = view.threats
    .filter(({ at, echo, shielded }) => {
      const spread = echo === 'spores' && reach.some((pos) => sameCell(pos, at));
      return !shielded && !isImmune(me, echo) && (sameCell(at, me.pos) || spread);
    })
    .map(({ echo }) => echo);
  if (view.oil === 0) dangers.push('draft');
  return [...new Set(dangers)];
}

export interface OptionGroups {
  /** Towards the rooms nobody has seen yet. */
  unknown: ActionOption[];
  /** Chosen on the board: a way, a rubble heap, a prowler, an ally. */
  targeted: ActionOption[];
  /** Always listed, allowed or not. */
  standing: ActionOption[];
  end: ActionOption | undefined;
}

const UNKNOWN: ReadonlySet<Action['type']> = new Set(['explore', 'reveal']);
const TARGETED: ReadonlySet<Action['type']> = new Set([
  'move',
  'run',
  'clear',
  'rescue',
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
