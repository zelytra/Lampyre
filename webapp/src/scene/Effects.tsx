import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { cellKey } from '../game/grid';
import { placeOfEvent } from '../game/places';
import type { Cue } from '../game/store';
import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import type { Cell } from '../protocol/Cell';
import { randomFrom, toWorld } from './layout';
import { MARK, PAINT } from './palette';

/** A ring that spreads on the ground and fades. */
function Ripple({ at, color, reach }: { at: Cell; color: string; reach: number }) {
  const ring = useRef<Mesh>(null);
  const age = useRef(0);
  const [x, , z] = toWorld(at);
  useFrame((_, delta) => {
    age.current = Math.min(age.current + delta, 1);
    if (!ring.current) return;
    ring.current.scale.setScalar(0.2 + age.current * reach);
    (ring.current.material as MeshBasicMaterial).opacity = (1 - age.current) * 0.9;
  });
  return (
    <mesh ref={ring} position={[x, 0.2, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.82, 1, 40]} />
      <meshBasicMaterial color={color} transparent side={DoubleSide} depthWrite={false} />
    </mesh>
  );
}

/** A handful of beads thrown over a tile: gas, or the rocks of a collapse. */
function Burst({ at, color, seed }: { at: Cell; color: string; seed: number }) {
  const cloud = useRef<Group>(null);
  const age = useRef(0);
  const grains = useMemo(() => {
    const random = randomFrom(seed);
    return Array.from({ length: 26 }, () => {
      const angle = random() * Math.PI * 2;
      const speed = 0.5 + random() * 1.6;
      return {
        x: Math.cos(angle) * speed,
        y: 0.4 + random() * 1.3,
        z: Math.sin(angle) * speed,
        size: 0.04 + random() * 0.09,
      };
    });
  }, [seed]);
  useFrame((_, delta) => {
    age.current = Math.min(age.current + delta, 1.2);
    const spread = 1 - (1 - age.current / 1.2) ** 3;
    cloud.current?.children.forEach((grain, index) => {
      const { x, y, z } = grains[index];
      grain.position.set(x * spread, y * spread, z * spread);
      ((grain as Mesh).material as MeshBasicMaterial).opacity = (1 - age.current / 1.2) * 0.85;
    });
  });
  return (
    <group ref={cloud} position={toWorld(at, 0.15)}>
      {grains.map(({ size }, index) => (
        <mesh key={index}>
          <icosahedronGeometry args={[size, 0]} />
          <meshBasicMaterial color={color} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const RIPPLES: Partial<Record<Event['type'], { color: string; reach: number }>> = {
  flooded: { color: MARK.water, reach: 1.8 },
  roped: { color: MARK.reach, reach: 1.3 },
  hidden: { color: MARK.run, reach: 1 },
  breathLost: { color: MARK.danger, reach: 1.1 },
  breathGained: { color: MARK.heal, reach: 1.1 },
  taken: { color: MARK.danger, reach: 2.2 },
  prowlerSpawned: { color: MARK.danger, reach: 1.6 },
  prowlerRepelled: { color: MARK.repel, reach: 2 },
  ordered: { color: MARK.run, reach: 1.1 },
  dived: { color: MARK.water, reach: 1.4 },
  surfaced: { color: MARK.water, reach: 1.4 },
};

const DUSTY: ReadonlySet<Event['type']> = new Set(['collapsed', 'blasted', 'cleared']);

export function Effects({ cue, view }: { cue: Cue | null; view: GameView }) {
  if (!cue) return null;
  if (cue.event.type === 'sporesReleased') {
    return view.tiles
      .filter(({ feature }) => feature === 'spores')
      .map(({ pos }) => (
        <Burst key={`${cue.id}${cellKey(pos)}`} at={pos} color={MARK.gas} seed={cue.id} />
      ));
  }
  const at = placeOfEvent(cue.event, view);
  if (!at) return null;
  const ripple = RIPPLES[cue.event.type];
  return (
    <>
      {ripple && <Ripple key={`r${cue.id}`} at={at} {...ripple} />}
      {DUSTY.has(cue.event.type) && (
        <Burst key={`d${cue.id}`} at={at} color={PAINT.rock} seed={cue.id} />
      )}
    </>
  );
}
