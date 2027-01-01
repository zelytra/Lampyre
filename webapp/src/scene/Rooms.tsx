import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import { type Group, MathUtils } from 'three';
import { cellKey } from '../game/grid';
import type { Cell } from '../protocol/Cell';
import type { Feature } from '../protocol/Feature';
import type { Pending } from '../protocol/Pending';
import type { Tile } from '../protocol/Tile';
import { FeatureDecor, StateDecor } from './Decor';
import { angleOf, seedOf, toWorld } from './layout';
import { GLOW } from './palette';
import { buildCrystals, buildRoom } from './rock';

interface StoneProps {
  openings: number;
  feature: Feature;
  seed: number;
  /** Still in the hand of the player. */
  held?: boolean;
}

/** The stone of a room, with the crystals that grow on it. */
function Stone({ openings, feature, seed, held = false }: StoneProps) {
  const stone = useMemo(() => buildRoom(openings, feature, seed), [openings, feature, seed]);
  const crystals = useMemo(() => buildCrystals(openings, seed), [openings, seed]);
  useEffect(() => () => stone.dispose(), [stone]);
  useEffect(() => () => crystals?.dispose(), [crystals]);
  return (
    <>
      <mesh geometry={stone} receiveShadow={!held} castShadow>
        <meshStandardMaterial
          vertexColors
          flatShading
          roughness={0.95}
          emissive="#6fe3c4"
          emissiveIntensity={held ? 0.07 : 0}
        />
      </mesh>
      {crystals && (
        <mesh geometry={crystals}>
          <meshStandardMaterial
            color={GLOW.quartz}
            emissive={GLOW.quartz}
            emissiveIntensity={0.55}
            flatShading
            roughness={0.25}
          />
        </mesh>
      )}
    </>
  );
}

/** A room of the board. It rises out of the dark when it is found. */
const Room = memo(function Room({ tile, toxic }: { tile: Tile; toxic: boolean }) {
  const group = useRef<Group>(null);
  const seed = seedOf(tile.pos);
  const [x, , z] = toWorld(tile.pos);
  useFrame((_, delta) => {
    if (group.current)
      group.current.position.y = MathUtils.damp(group.current.position.y, 0, 5, delta);
  });
  return (
    <group ref={group} position={[x, tile.feature === 'lift' ? 0 : -1.6, z]}>
      <Stone openings={tile.openings} feature={tile.feature} seed={seed} />
      <FeatureDecor room={tile} seed={seed} />
      <StateDecor tile={tile} seed={seed} toxic={toxic} />
    </group>
  );
});

export function Rooms({ tiles, spores }: { tiles: Tile[]; spores: boolean }) {
  return tiles.map((tile) => (
    <Room key={cellKey(tile.pos)} tile={tile} toxic={spores && tile.feature === 'spores'} />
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
      <Stone openings={room.openings} feature={room.feature} seed={seed} held />
      {/* Before it is turned, a room that goes down goes down to the east. */}
      <FeatureDecor room={{ ...room, slope: 0 }} seed={seed} />
    </group>
  );
}
