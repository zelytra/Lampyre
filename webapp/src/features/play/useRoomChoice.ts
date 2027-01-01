import { useState } from 'react';
import { sameCell } from '../../game/grid';
import type { Action } from '../../protocol/Action';
import type { Advice } from '../../protocol/Advice';
import type { Cell } from '../../protocol/Cell';
import type { Hold } from '../../protocol/Hold';
import type { Pending } from '../../protocol/Pending';

export const wrap = (turns: number) => ((turns % 4) + 4) % 4;

export interface RoomChoice {
  offer: number;
  at: Cell | null;
  turns: number;
  /** The exits the room in hand can go to. */
  spots: Cell[];
  /** It fits there in one way only. */
  fixed: boolean;
  turn: (direction: 1 | -1) => void;
  moveTo: (at: Cell) => void;
  swap: () => void;
  action: Action | null;
}

interface Held {
  /** The draw this choice is about. */
  pending: Pending | null;
  offer: number;
  at: Cell | null;
  turns: number;
}

/** `offer` held over `wanted`, or over the first place it can go to. */
function hold(pending: Pending | null, offer: number, wanted: Cell | null): Held {
  const spots = pending?.offers[offer]?.spots ?? [];
  const spot = spots.find(({ at }) => wanted && sameCell(at, wanted)) ?? spots[0];
  return { pending, offer, at: spot?.at ?? null, turns: spot?.rotations[0] ?? 0 };
}

/** Where the room in hand starts: the exit the player pressed, else the one that is advised. */
function firstHold(pending: Pending | null, advice: Advice | null, pressed: Cell | null): Held {
  const advised = advice?.action.type === 'place' ? advice.action : null;
  const start = hold(pending, advised?.offer ?? 0, pressed ?? advised?.at ?? null);
  const asAdvised = advised && start.at && sameCell(start.at, advised.at);
  return asAdvised ? { ...start, turns: advised.rotation } : start;
}

/** `held` moved to where a teammate holds the room, if that is a place of this draw. */
function follow(held: Held, { offer, at, rotation }: Hold): Held {
  const spot = held.pending?.offers[offer]?.spots.find((known) => sameCell(known.at, at));
  if (!spot?.rotations.includes(rotation)) return held;
  const same = held.offer === offer && held.at && sameCell(held.at, at);
  const change = wrap(rotation - held.turns + 1) - 1;
  return same && change === 0 ? held : { ...held, offer, at, turns: held.turns + change };
}

/** The room in hand, its place and its orientation: only ever what the server accepts. */
export function useRoomChoice(
  pending: Pending | null,
  advice: Advice | null,
  pressed: Cell | null,
  /** Where a teammate holds it, when the draw is theirs. */
  theirs: Hold | null = null,
): RoomChoice {
  const [held, setHeld] = useState(() => firstHold(pending, advice, pressed));
  // Another room in hand: start again from what is best for it.
  const own = held.pending === pending ? held : firstHold(pending, advice, pressed);
  const current = theirs ? follow(own, theirs) : own;
  if (current !== held) setHeld(current);

  const { offer, at, turns } = current;
  const spots = pending?.offers[offer]?.spots ?? [];
  const allowed = spots.find((spot) => at && sameCell(spot.at, at))?.rotations ?? [];

  return {
    offer,
    at,
    turns,
    spots: spots.map((spot) => spot.at),
    fixed: allowed.length < 2,
    turn: (direction) => {
      if (allowed.length < 2) return;
      let next = turns + direction;
      while (!allowed.includes(wrap(next))) next += direction;
      setHeld({ ...current, turns: next });
    },
    moveTo: (to) => setHeld(hold(pending, offer, to)),
    swap: () => {
      if (pending) setHeld(hold(pending, (offer + 1) % pending.offers.length, at));
    },
    action: at && { type: 'place', offer, at, rotation: wrap(turns) },
  };
}
