import { sameCell } from '../game/grid';
import type { Cell } from '../protocol/Cell';

/** How long the mouse rests on a room, and a finger stays on it, before it is told. */
const MOUSE_REST = 250;
const FINGER_REST = 450;
/** A finger that has gone that far, in pixels, is turning the view. */
const SLIP = 10;

/**
 * Tells on which room of `board` the mouse rests, or a finger stays, and null when it is over. What
 * a finger has asked about is there until the next press, and its going away plays nothing.
 */
export function watchRooms(
  board: HTMLElement,
  roomAt: (x: number, y: number) => Cell | null,
  onRest: (at: Cell | null) => void,
): () => void {
  let timer = 0;
  let over: Cell | null = null;
  let start = { x: 0, y: 0 };
  let held = false;

  const forget = () => {
    window.clearTimeout(timer);
    over = null;
    onRest(null);
  };
  const rest = (at: Cell | null, during: number, finger: boolean) => {
    over = at;
    if (!at) return;
    timer = window.setTimeout(() => {
      held = finger;
      onRest(at);
    }, during);
  };
  const onMove = ({ pointerType, buttons, clientX: x, clientY: y }: PointerEvent) => {
    if (pointerType !== 'mouse') {
      if (Math.hypot(x - start.x, y - start.y) > SLIP) window.clearTimeout(timer);
      return;
    }
    if (buttons) return;
    const at = roomAt(x, y);
    if (at && over && sameCell(at, over)) return;
    forget();
    rest(at, MOUSE_REST, false);
  };
  const onDown = ({ pointerType, isPrimary, clientX: x, clientY: y }: PointerEvent) => {
    forget();
    held = false;
    if (pointerType === 'mouse' || !isPrimary) return;
    start = { x, y };
    rest(roomAt(x, y), FINGER_REST, true);
  };
  const onUp = ({ pointerType }: PointerEvent) => {
    if (pointerType !== 'mouse') window.clearTimeout(timer);
  };
  const onLeave = ({ pointerType }: PointerEvent) => {
    if (pointerType === 'mouse') forget();
  };
  const onClick = (event: MouseEvent) => {
    if (held) event.stopPropagation();
    held = false;
  };

  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onUp);
  board.addEventListener('pointerleave', onLeave);
  board.addEventListener('click', onClick);
  return () => {
    window.clearTimeout(timer);
    board.removeEventListener('pointermove', onMove);
    board.removeEventListener('pointerdown', onDown);
    board.removeEventListener('pointerup', onUp);
    board.removeEventListener('pointercancel', onUp);
    board.removeEventListener('pointerleave', onLeave);
    board.removeEventListener('click', onClick);
  };
}
