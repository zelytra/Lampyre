import { act, renderHook } from '@testing-library/react';
import type { Pending } from '../../protocol/Pending';
import { useRoomChoice } from './useRoomChoice';

const EAST = { x: 1, y: 0 };
const SOUTH = { x: 0, y: 1 };
const NORTH = { x: 0, y: -1 };
const pending: Pending = {
  enter: true,
  redrawn: false,
  offers: [
    {
      room: { feature: 'gallery', breaks: null, openings: 0b0101 },
      spots: [
        { at: EAST, rotations: [0, 2] },
        { at: SOUTH, rotations: [1, 3] },
      ],
    },
    {
      room: { feature: 'basin', breaks: null, openings: 0b0111 },
      spots: [
        { at: EAST, rotations: [1, 2, 3] },
        { at: NORTH, rotations: [0] },
      ],
    },
  ],
};

test('turning only stops on orientations the server accepts', () => {
  const { result } = renderHook(() => useRoomChoice(pending, null, null));
  act(() => result.current.turn(1));
  expect(result.current.action).toEqual({ type: 'place', offer: 0, at: EAST, rotation: 2 });
  act(() => result.current.turn(1));
  expect(result.current.action).toEqual({ type: 'place', offer: 0, at: EAST, rotation: 0 });
  act(() => result.current.turn(-1));
  expect(result.current.action).toEqual({ type: 'place', offer: 0, at: EAST, rotation: 2 });
});

test('the room can go to another exit, in an orientation that fits there', () => {
  const { result } = renderHook(() => useRoomChoice(pending, null, null));
  expect(result.current.spots).toEqual([EAST, SOUTH]);
  act(() => result.current.moveTo(SOUTH));
  expect(result.current.action).toEqual({ type: 'place', offer: 0, at: SOUTH, rotation: 1 });
});

test('the geologist can look at the other room, which stays at the same exit when it fits', () => {
  const { result } = renderHook(() => useRoomChoice(pending, null, null));
  act(() => result.current.swap());
  expect(result.current.action).toEqual({ type: 'place', offer: 1, at: EAST, rotation: 1 });
  act(() => result.current.moveTo(NORTH));
  act(() => result.current.swap());
  expect(result.current.action).toEqual({ type: 'place', offer: 0, at: EAST, rotation: 0 });
});

test('the exit the player pressed comes first, then the advised one', () => {
  const advice = {
    action: { type: 'place', offer: 1, at: NORTH, rotation: 0 },
    reason: 'chooseRoom',
  } as const;
  const advised = renderHook(() => useRoomChoice(pending, advice, null));
  expect(advised.result.current.action).toEqual(advice.action);
  const pressed = renderHook(() => useRoomChoice(pending, null, SOUTH));
  expect(pressed.result.current.action).toEqual({
    type: 'place',
    offer: 0,
    at: SOUTH,
    rotation: 1,
  });
  const nowhere = renderHook(() => useRoomChoice(pending, null, { x: 9, y: 9 }));
  expect(nowhere.result.current.action).toMatchObject({ offer: 0, at: EAST });
});

test('a teammate sees the room where it is held, turning the short way', () => {
  const { result, rerender } = renderHook(({ hold }) => useRoomChoice(pending, null, null, hold), {
    initialProps: { hold: { offer: 1, at: EAST, rotation: 1 } },
  });
  expect(result.current).toMatchObject({ offer: 1, at: EAST, turns: 1 });
  rerender({ hold: { offer: 0, at: SOUTH, rotation: 3 } });
  expect(result.current).toMatchObject({ offer: 0, at: SOUTH, turns: 3 });
  rerender({ hold: { offer: 0, at: EAST, rotation: 0 } });
  expect(result.current).toMatchObject({ offer: 0, at: EAST, turns: 4 });
  // Not one of the places of this draw: it is about another one.
  rerender({ hold: { offer: 0, at: NORTH, rotation: 0 } });
  expect(result.current).toMatchObject({ offer: 0, at: EAST });
});

test('a room that fits in one way only is not turned round to come back to the same', () => {
  const { result } = renderHook(() => useRoomChoice(pending, null, null));
  expect(result.current.fixed).toBe(false);
  act(() => result.current.swap());
  act(() => result.current.moveTo(NORTH));
  expect(result.current.fixed).toBe(true);
  act(() => result.current.turn(1));
  expect(result.current.turns).toBe(0);
});
