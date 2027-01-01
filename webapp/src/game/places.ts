import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import type { Cell } from '../protocol/Cell';

/** The room an event happens in, which is also what the camera looks at. */
export function placeOfEvent(event: Event, view: GameView): Cell | null {
  switch (event.type) {
    case 'moved':
    case 'prowlerMoved':
      return event.to;
    case 'tilePlaced':
      return event.tile.pos;
    case 'turnStarted':
    case 'breathLost':
    case 'breathGained':
    case 'downed':
    case 'ascended':
      return view.explorers.find(({ seat }) => seat === event.seat)?.pos ?? null;
    case 'prowlerStruck':
    case 'prowlerDazed':
    case 'prowlerRecovered':
      return view.prowlers.find(({ id }) => id === event.id)?.pos ?? null;
    default:
      return 'at' in event ? event.at : null;
  }
}
