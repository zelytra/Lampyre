import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { tileAt } from '../game/grid';
import type { Cell } from '../protocol/Cell';
import type { Tile } from '../protocol/Tile';
import { APOTHEM, cellAt, toWorld } from './layout';
import { watchRooms } from './pointing';

const GROUND = new Plane(new Vector3(0, 1, 0), 0);

interface InspectorProps {
  tiles: Tile[];
  /** The room being told about. */
  at: Cell | null;
  /** What is written about it, kept beside it whatever the view does. */
  note: RefObject<HTMLElement | null>;
  onInspect: (at: Cell | null) => void;
}

/** Finds the room under the mouse or the finger, whatever stands or is marked on it. */
export function Inspector({ tiles, at, note, onInspect }: InspectorProps) {
  const canvas = useThree(({ gl }) => gl.domElement);
  const camera = useThree((state) => state.camera);
  const known = useRef(tiles);
  useEffect(() => {
    known.current = tiles;
  }, [tiles]);

  useEffect(() => {
    const ray = new Raycaster();
    const ground = new Vector3();
    const roomAt = (clientX: number, clientY: number) => {
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const x = ((clientX - left) / width) * 2 - 1;
      const y = 1 - ((clientY - top) / height) * 2;
      ray.setFromCamera(new Vector2(x, y), camera);
      if (!ray.ray.intersectPlane(GROUND, ground)) return null;
      return tileAt(known.current, cellAt(ground.x, ground.z))?.pos ?? null;
    };
    return watchRooms(canvas, roomAt, onInspect);
  }, [canvas, camera, onInspect]);

  useFrame(() => {
    if (!at || !note.current) return;
    const [x, , z] = toWorld(at);
    const side = new Vector3(x, 0, z).project(camera).y > 0 ? 'under' : 'over';
    const edge = new Vector3(x, 0, z + (side === 'under' ? APOTHEM : -APOTHEM)).project(camera);
    note.current.dataset.side = side;
    note.current.style.setProperty('--x', `${((edge.x + 1) / 2) * 100}%`);
    note.current.style.setProperty('--y', `${((1 - edge.y) / 2) * 100}%`);
  });
  return null;
}
