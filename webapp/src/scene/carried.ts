import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group } from 'three';
import { prefersReducedMotion } from '../game/store';
import { hop, type Point } from './layout';

/** How long a hand takes to move a piece, and a little more for each unit it crosses. */
const LIFT = 0.34;
const REACH = 0.05;

interface Trip {
  from: Point;
  to: Point;
  /** Seconds since it left. Below zero, it waits. */
  time: number;
}

const samePlace = (a: Point, b: Point) => a.every((value, axis) => value === b[axis]);

/**
 * Carries a piece to `target` whenever that changes, in an arc, as a hand would. It starts from
 * `from` after `wait` seconds when it is not there yet.
 */
export function useCarried(target: Point, from: Point = target, wait = 0) {
  const piece = useRef<Group>(null);
  const trip = useRef<Trip>({ from, to: target, time: samePlace(from, target) ? 9 : -wait });
  const [start] = useState(() => [...from] as [number, number, number]);
  useFrame((_, delta) => {
    if (!piece.current) return;
    const { position } = piece.current;
    if (!samePlace(trip.current.to, target))
      trip.current = { from: [position.x, position.y, position.z], to: target, time: 0 };
    const { from: left, to } = trip.current;
    const lasts = LIFT + REACH * Math.hypot(to[0] - left[0], to[2] - left[2]);
    // A tab that slept would otherwise skip the whole way.
    trip.current.time += prefersReducedMotion() ? lasts : Math.min(delta, 0.05);
    const part = Math.min(Math.max(trip.current.time / lasts, 0), 1);
    position.set(...hop(left, to, part));
  });
  return { piece, start };
}
