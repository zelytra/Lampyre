import type { Cell } from '../protocol/Cell';
import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';

/** The room an event happens in, which is also what the camera looks at. */
export function placeOfEvent(event: Event, view: GameView): Cell | null {
  switch (event.type) {
    case 'moved':
    case 'prowlerMoved':
      return event.to;
    case 'tilePlaced':
      return event.tile.pos;
    case 'prowlerSpawned':
      return event.prowler.pos;
    case 'prowlerDazed':
      return view.prowlers.find(({ id }) => id === event.id)?.pos ?? null;
    default:
      if ('at' in event) return event.at;
      if ('seat' in event) return view.explorers.find(({ seat }) => seat === event.seat)!.pos;
      return null;
  }
}
