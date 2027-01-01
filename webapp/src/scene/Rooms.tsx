import { useFrame } from '@react-three/fiber';
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  type BufferGeometry,
  CanvasTexture,
  type Group,
  MathUtils,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { cellKey } from '../game/grid';
import { prefersReducedMotion } from '../game/store';
import type { Cell } from '../protocol/Cell';
import type { Pending } from '../protocol/Pending';
import type { Tile } from '../protocol/Tile';
import { angleOf, APOTHEM, seedOf, toWorld, turnedBy } from './layout';
import { INK, PAINT } from './palette';
import { FLOOD, GAS, RUBBLE, SLIP, TILE_BODY, TILE_FACE } from './pieces';
import { type Slip, slipKey, slipsOf } from './slips';
import { type Print, printHole, printRoom, printRope } from './survey';

const SHARPNESS = 384;
/** How much of a print is seen without any lamp. */
const GLOWS = 0.24;
const CARDBOARD = new MeshStandardMaterial({ color: INK.board, roughness: 0.95 });

type Draw = (pen: CanvasRenderingContext2D, width: number, height: number) => void;

function printed(draw: Draw, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A piece of board with a print stuck on it. */
function Board({
  body,
  face,
  print,
}: Record<'body' | 'face', BufferGeometry> & { print: Texture }) {
  useEffect(() => () => print.dispose(), [print]);
  return (
    <>
      <mesh geometry={body} material={CARDBOARD} castShadow receiveShadow />
      <mesh geometry={face} receiveShadow>
        {/* What is lightest in the print is what glows in the cave. */}
        <meshStandardMaterial
          map={print}
          emissiveMap={print}
          emissive="#ffffff"
          emissiveIntensity={GLOWS}
          roughness={0.85}
        />
      </mesh>
    </>
  );
}

/** A cardboard tile with its survey printed on it. */
function Cardboard({ print, seed }: { print: Print; seed: number }) {
  const { feature, openings, slope, breaks } = print;
  const faces = breaks?.join();
  const texture = useMemo(() => {
    const numbers = faces?.split(',').map(Number) ?? null;
    const room = { feature, openings, slope, breaks: numbers };
    return printed((pen) => printRoom(pen, room, seed, SHARPNESS), SHARPNESS, SHARPNESS);
  }, [feature, openings, slope, faces, seed]);
  return <Board body={TILE_BODY} face={TILE_FACE} print={texture} />;
}

/** From how high a piece is dropped, and how fast it falls. */
const HAND = 0.95;
const FALL = 13;

/** Lets go of what it holds, over its place. */
function Dropped({ children, at = [0, 0, 0] }: { children: ReactNode; at?: readonly number[] }) {
  const piece = useRef<Group>(null);
  const speed = useRef(0);
  const [x, y, z] = at;
  const [start] = useState(() => (prefersReducedMotion() ? 0 : HAND));
  useFrame((_, delta) => {
    if (!piece.current) return;
    const { position } = piece.current;
    if (position.y <= y && speed.current === 0) return;
    const step = Math.min(delta, 0.05);
    speed.current += FALL * step;
    position.y -= speed.current * step;
    if (position.y > y) return;
    position.y = y;
    // It bounces once or twice, then stays.
    speed.current = speed.current > 1 ? -speed.current * 0.24 : 0;
  });
  return (
    <group ref={piece} position={[x, y + start, z]}>
      {children}
    </group>
  );
}

/** What fills a room lies in the middle of it, and leaves the front to the pawns. */
const TOKEN = [0, 0, -0.12] as const;

const Wood = ({ color }: { color: string }) => (
  <meshStandardMaterial color={color} roughness={0.5} />
);

/** What has happened to a room, told by the pieces that lie on it. */
function Tokens({ tile, toxic }: { tile: Tile; toxic: boolean }) {
  const { flooded, rubble } = tile;
  return (
    <>
      {flooded && (
        <Dropped at={TOKEN}>
          <mesh geometry={FLOOD.water} castShadow receiveShadow>
            <Wood color={PAINT.flood} />
          </mesh>
          <mesh geometry={FLOOD.rings} receiveShadow>
            <Wood color={PAINT.rings} />
          </mesh>
        </Dropped>
      )}
      {toxic && (
        <Dropped at={TOKEN}>
          <mesh geometry={GAS} castShadow>
            <meshStandardMaterial color={PAINT.fume} transparent opacity={0.86} roughness={0.7} />
          </mesh>
        </Dropped>
      )}
      {rubble && (
        <Dropped at={TOKEN}>
          <mesh geometry={RUBBLE.base} castShadow>
            <Wood color={PAINT.shade} />
          </mesh>
          <mesh geometry={RUBBLE.stones} castShadow receiveShadow>
            <meshStandardMaterial color={PAINT.rock} roughness={0.55} flatShading />
          </mesh>
        </Dropped>
      )}
    </>
  );
}

/** A tile of the board, put down when it is found. */
const Room = memo(function Room({ tile, toxic }: { tile: Tile; toxic: boolean }) {
  const { openings, blasted } = tile;
  return (
    <group position={toWorld(tile.pos)}>
      <Dropped>
        {/* A charge does not change what is printed: it is a slip laid over it. */}
        <Cardboard print={{ ...tile, openings: openings & ~blasted }} seed={seedOf(tile.pos)} />
        <Tokens tile={tile} toxic={toxic} />
      </Dropped>
    </group>
  );
});

export function Rooms({ tiles, spores }: { tiles: Tile[]; spores: boolean }) {
  return tiles.map((tile) => (
    <Room key={cellKey(tile.pos)} tile={tile} toxic={spores && tile.feature === 'spores'} />
  ));
}

/** A rope or a breach: it lies across the border of the two rooms it links. */
function Link({ slip: { at, dir, on } }: { slip: Slip }) {
  const texture = useMemo(
    () => printed((pen, size) => (on ? printRope(pen, size, on) : printHole(pen, size)), 224, 224),
    [on],
  );
  const [x, y, z] = toWorld(at);
  const [aside, along] = turnedBy(dir, [APOTHEM, 0]);
  return (
    <group position={[x + aside, y, z + along]} rotation={[0, -angleOf(dir), 0]}>
      <Dropped>
        <Board {...SLIP} print={texture} />
      </Dropped>
    </group>
  );
}

export function Links({ tiles }: { tiles: Tile[] }) {
  return slipsOf(tiles).map((slip) => <Link key={slipKey(slip)} slip={slip} />);
}

interface PendingRoomProps {
  pending: Pending;
  offer: number;
  at: Cell;
  /** Turns counted without wrapping at four, so that the tile always takes the short way. */
  turns: number;
  onTurn?: () => void;
}

/** The tile in hand: it is held over its place until it is put down. */
export function PendingRoom({ pending, offer, at, turns, onTurn }: PendingRoomProps) {
  const group = useRef<Group>(null);
  const { room } = pending.offers[offer] ?? pending.offers[0];
  const [x, , z] = toWorld(at);
  const start = useRef({ x, z, turn: -angleOf(turns) });
  useFrame(({ clock }, delta) => {
    if (!group.current) return;
    const { position, rotation } = group.current;
    const sway = prefersReducedMotion() ? 0 : Math.sin(clock.elapsedTime * 2) * 0.04;
    position.x = MathUtils.damp(position.x, x, 9, delta);
    position.z = MathUtils.damp(position.z, z, 9, delta);
    position.y = MathUtils.damp(position.y, 0.62 + sway, 6, delta);
    // Three turns counter-clockwise seen from above, directions turn clockwise.
    rotation.y = MathUtils.damp(rotation.y, -angleOf(turns), 9, delta);
  });
  return (
    <group
      ref={group}
      position={[start.current.x, 2.2, start.current.z]}
      rotation={[0, start.current.turn, 0]}
      onClick={(event) => {
        event.stopPropagation();
        onTurn?.();
      }}
    >
      {/* Before it is turned, a room that goes up or down does so to the east. */}
      <Cardboard
        print={{ ...room, slope: room.feature === 'ledge' || room.feature === 'slide' ? 0 : null }}
        seed={room.openings * 31 + offer}
      />
    </group>
  );
}
