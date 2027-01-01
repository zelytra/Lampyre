import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type Group, MathUtils } from 'three';
import { cellKey } from '../game/grid';
import { prefersReducedMotion } from '../game/store';
import type { Cell } from '../protocol/Cell';
import type { Feature } from '../protocol/Feature';
import type { Pending } from '../protocol/Pending';
import type { Tile } from '../protocol/Tile';
import { FeatureDecor, StateDecor } from './Decor';
import { angleOf, APOTHEM, seedOf, toWorld } from './layout';
import { preloadModel, useGrain, useModel } from './model';
import grain from './models/rooms-rock.webp';
import rooms from './models/rooms.glb?url';
import { buildRoom, type Kit, kitOf } from './rock';
import { breath, HELD, layGrain, STONE } from './stone';

preloadModel(rooms);

/** The pieces that rooms are made of. */
function useKit() {
  const { scene } = useModel(rooms);
  layGrain(useGrain(grain));
  return useMemo(() => kitOf(scene), [scene]);
}

interface StoneProps {
  kit: Kit;
  openings: number;
  feature: Feature;
  slope: number | null;
  seed: number;
  /** Still in the hand of the player. */
  held?: boolean;
}

/** The stone of a room, with what grows on it. */
function Stone({ kit, openings, feature, slope, seed, held = false }: StoneProps) {
  const stone = useMemo(
    () => buildRoom(kit, { openings, feature, slope }, seed),
    [kit, openings, feature, slope, seed],
  );
  useEffect(() => () => stone.dispose(), [stone]);
  return <mesh geometry={stone} material={held ? HELD : STONE} receiveShadow={!held} castShadow />;
}

interface RoomProps {
  kit: Kit;
  tile: Tile;
  toxic: boolean;
}

/** A room of the board. It rises out of the dark when it is found. */
const Room = memo(function Room({ kit, tile, toxic }: RoomProps) {
  const group = useRef<Group>(null);
  const [before] = useState(tile);
  const { pos, openings, feature, slope } = tile;
  const [x, , z] = toWorld(pos);
  useFrame((_, delta) => {
    if (group.current)
      group.current.position.y = MathUtils.damp(group.current.position.y, 0, 5, delta);
  });
  return (
    <group ref={group} position={[x, feature === 'lift' ? 0 : -1.6, z]}>
      <Stone {...{ kit, openings, feature, slope }} seed={seedOf(pos)} />
      <FeatureDecor room={tile} kit={kit} />
      <StateDecor tile={tile} before={before} toxic={toxic} />
    </group>
  );
});

export function Rooms({ tiles, spores }: { tiles: Tile[]; spores: boolean }) {
  const kit = useKit();
  useFrame((_, delta) => {
    if (!prefersReducedMotion()) breath.value += delta;
  });
  return tiles.map((tile) => (
    <Room
      key={cellKey(tile.pos)}
      kit={kit}
      tile={tile}
      toxic={spores && tile.feature === 'spores'}
    />
  ));
}

/** What stands for the rooms until their stone is there. */
export function BareRooms({ tiles }: { tiles: Tile[] }) {
  return tiles.map(({ pos }) => (
    <mesh key={cellKey(pos)} position={toWorld(pos, -0.06)}>
      <boxGeometry args={[APOTHEM * 1.96, 0.1, APOTHEM * 1.96]} />
      <meshStandardMaterial color="#2b4252" />
    </mesh>
  ));
}

interface PendingRoomProps {
  pending: Pending;
  offer: number;
  at: Cell;
  /** Turns counted without wrapping at four, so that the room always takes the short way. */
  turns: number;
  onTurn?: () => void;
}

/** The room in hand: it hovers over its place until it is put down. */
export function PendingRoom({ pending, offer, at, turns, onTurn }: PendingRoomProps) {
  const kit = useKit();
  const group = useRef<Group>(null);
  const { room } = pending.offers[offer] ?? pending.offers[0];
  const seed = seedOf(at);
  const [x, , z] = toWorld(at);
  const start = useRef({ x, z, turn: -angleOf(turns) });
  useFrame(({ clock }, delta) => {
    if (!group.current) return;
    const { position, rotation } = group.current;
    position.x = MathUtils.damp(position.x, x, 9, delta);
    position.z = MathUtils.damp(position.z, z, 9, delta);
    position.y = MathUtils.damp(position.y, 0.5 + Math.sin(clock.elapsedTime * 2) * 0.06, 6, delta);
    // Three turns counter-clockwise seen from above, directions turn clockwise.
    rotation.y = MathUtils.damp(rotation.y, -angleOf(turns), 9, delta);
  });
  return (
    <group
      ref={group}
      position={[start.current.x, 2.4, start.current.z]}
      rotation={[0, start.current.turn, 0]}
      onClick={(event) => {
        event.stopPropagation();
        onTurn?.();
      }}
    >
      {/* Before it is turned, a room that goes up or down does so to the east. */}
      <Stone {...{ kit, ...room }} slope={0} seed={seed} held />
      <FeatureDecor room={{ ...room, slope: 0 }} kit={kit} />
    </group>
  );
}
