import { fireEvent } from '@testing-library/react';
import type { Cell } from '../protocol/Cell';
import { watchRooms } from './pointing';

/** Rooms a hundred pixels wide, in a row: there is none under 0. */
const roomAt = (x: number) => (x < 0 ? null : { x: Math.floor(x / 100), y: 0 });
const mouse = { pointerType: 'mouse', clientY: 0 };
const finger = { pointerType: 'touch', isPrimary: true, clientY: 0 };

let board: HTMLElement;
let told: ReturnType<typeof vi.fn<(at: Cell | null) => void>>;
let stop: () => void;
const last = () => told.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.useFakeTimers();
  board = document.createElement('div');
  told = vi.fn();
  stop = watchRooms(board, roomAt, told);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

test('the mouse has to rest on a room, which is then told once', () => {
  fireEvent.pointerMove(board, { ...mouse, clientX: 10 });
  fireEvent.pointerMove(board, { ...mouse, clientX: 120 });
  vi.advanceTimersByTime(100);
  expect(last()).toBeNull();
  fireEvent.pointerMove(board, { ...mouse, clientX: 130 });
  vi.advanceTimersByTime(300);
  expect(last()).toEqual({ x: 1, y: 0 });
  const calls = told.mock.calls.length;
  fireEvent.pointerMove(board, { ...mouse, clientX: 140 });
  expect(told).toHaveBeenCalledTimes(calls);
});

test('it is over when the mouse goes to no room, presses or leaves', () => {
  const rest = () => {
    fireEvent.pointerMove(board, { ...mouse, clientX: 10 });
    vi.advanceTimersByTime(400);
    expect(last()).toEqual({ x: 0, y: 0 });
  };
  rest();
  fireEvent.pointerMove(board, { ...mouse, clientX: -10 });
  expect(last()).toBeNull();
  rest();
  fireEvent.pointerDown(board, { ...mouse, clientX: 10 });
  expect(last()).toBeNull();
  rest();
  fireEvent.pointerLeave(board, { ...mouse });
  expect(last()).toBeNull();
});

test('nothing is told while the view is being turned with the mouse', () => {
  fireEvent.pointerMove(board, { ...mouse, clientX: 10, buttons: 1 });
  vi.advanceTimersByTime(1000);
  expect(told).not.toHaveBeenCalledWith({ x: 0, y: 0 });
});

describe('a finger', () => {
  const clicked = () => {
    const pick = vi.fn();
    const table = document.createElement('div');
    table.append(board);
    table.addEventListener('click', pick);
    fireEvent.click(board);
    return pick.mock.calls.length > 0;
  };

  it('that stays on a room is told of it, and does not play there when it goes', () => {
    fireEvent.pointerDown(board, { ...finger, clientX: 210 });
    vi.advanceTimersByTime(600);
    expect(last()).toEqual({ x: 2, y: 0 });
    fireEvent.pointerUp(board, { ...finger, clientX: 210 });
    expect(clicked()).toBe(false);
    expect(last()).toEqual({ x: 2, y: 0 });
    // The next press is a press like any other.
    fireEvent.pointerDown(board, { ...finger, clientX: 210 });
    fireEvent.pointerUp(board, { ...finger, clientX: 210 });
    expect(last()).toBeNull();
    expect(clicked()).toBe(true);
  });

  it('that only taps, slides or has company is told nothing', () => {
    fireEvent.pointerDown(board, { ...finger, clientX: 10 });
    fireEvent.pointerUp(board, { ...finger, clientX: 10 });
    vi.advanceTimersByTime(1000);
    fireEvent.pointerDown(board, { ...finger, clientX: 10 });
    fireEvent.pointerMove(board, { ...finger, clientX: 60 });
    vi.advanceTimersByTime(1000);
    fireEvent.pointerDown(board, { ...finger, clientX: 10 });
    fireEvent.pointerDown(board, { ...finger, clientX: 90, isPrimary: false });
    vi.advanceTimersByTime(1000);
    for (const [at] of told.mock.calls) expect(at).toBeNull();
  });
});
