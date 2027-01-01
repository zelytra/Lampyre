import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  type Material,
  MathUtils,
  type Mesh,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { isOpen, SIDES } from '../game/grid';
import { prefersReducedMotion } from '../game/store';
import type { Tile } from '../protocol/Tile';
import { PIPS } from '../shared/pips';
import { angleOf, APOTHEM } from './layout';
import { isMesh, preloadModel, useActor } from './model';
import breach from './models/breach.glb?url';
import rubble from './models/rubble.glb?url';
import { GLOW } from './palette';
import { buildPiece, type Kit } from './rock';
import { BROKEN, makeWater, STONE, STREAM } from './stone';

preloadModel(rubble);
preloadModel(breach);

/** How far water goes from the middle of a basin, and how high, at rest and in a flood. */
const POOL = { reach: 0.74, y: -0.035 };
const FLOOD = { reach: 1.6, y: 0.17 };

/** The pool of a basin, which swells over the whole room in a flood. */
function Water({ flooded }: { flooded: boolean }) {
  const water = useRef<Mesh>(null);
  const reach = useRef({ value: POOL.reach });
  const material = useMemo(() => makeWater(reach.current), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, delta) => {
    if (!water.current) return;
    const { position } = water.current;
    const level = flooded ? FLOOD : POOL;
    reach.current.value = MathUtils.damp(reach.current.value, level.reach, 2.5, delta);
    position.y = MathUtils.damp(position.y, level.y, 2.5, delta);
  });
  return (
    <mesh ref={water} material={material} position={[0, POOL.y, 0]}>
      <boxGeometry args={[2 * APOTHEM, 0.001, 2 * APOTHEM]} />
    </mesh>
  );
}

/** Turns what it holds, drawn for the east, towards `dir`. */
function Towards({ dir, children }: { dir: number; children: ReactNode }) {
  return <group rotation={[0, -angleOf(dir), 0]}>{children}</group>;
}

const PIP = 0.075;

/** The faces that bring a fault down, as two worn dice set in the floor. */
function DiceOfFault({ faces }: { faces: [number, number] }) {
  return faces.map((face, index) => (
    <group key={face} position={[index * 0.38 - 0.19, 0.03, 0.6]}>
      <mesh>
        <boxGeometry args={[0.3, 0.06, 0.3]} />
        <meshStandardMaterial color="#12303f" roughness={0.5} />
      </mesh>
      {PIPS[face].map(([x, y]) => (
        <mesh
          key={`${x}${y}`}
          position={[(x - 1) * PIP, 0.032, (y - 1) * PIP]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.033, 12]} />
          <meshBasicMaterial color="#9dfff0" />
        </mesh>
      ))}
    </group>
  ));
}

/** A piece of the cave that comes on top of a room: a rope that the team has rigged, or water. */
function Extra({ kit, piece, material = STONE }: { kit: Kit; piece: string; material?: Material }) {
  const extra = useMemo(() => buildPiece(kit, piece), [kit, piece]);
  useEffect(() => () => extra.dispose(), [extra]);
  return <mesh geometry={extra} material={material} castShadow={material === STONE} />;
}

/** The air of a mushroom grotto while its spores fly. */
function Toxic() {
  return (
    <Sparkles
      count={34}
      scale={[1.9, 1.2, 1.9]}
      position={[0, 0.7, 0]}
      size={5}
      speed={prefersReducedMotion() ? 0 : 0.8}
      color={GLOW.spores}
    />
  );
}

/** A beam has no edge: it fades where it is seen from the side, and towards the top. */
function soften(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSide;\nvarying vec3 vEye;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vSide = normalMatrix * normal;
      vEye = -mvPosition.xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSide;\nvarying vec3 vEye;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      diffuseColor.a *= pow(abs(dot(normalize(vSide), normalize(vEye))), 2.5);`,
    );
}

/** Daylight falling down a shaft. */
function Shaft() {
  return (
    <group>
      <mesh position={[0, 3, 0]}>
        <cylinderGeometry args={[0.34, 0.8, 6, 24, 1, true]} />
        <meshBasicMaterial
          color={GLOW.daylight}
          transparent
          opacity={0.2}
          depthWrite={false}
          onBeforeCompile={soften}
        />
      </mesh>
    </group>
  );
}

/** Stones that physics dropped once and for all. `old` ones were there when the room was drawn. */
function Fallen({ url, clip, old }: { url: string; clip: string; old: boolean }) {
  const { model, performer } = useActor(url);
  useMemo(() => {
    model.traverse((part) => {
      if (isMesh(part)) part.material = BROKEN;
    });
  }, [model]);
  useEffect(() => {
    performer.hold(clip);
    if (!old) performer.act(clip, { from: 0 });
  }, [performer, clip, old]);
  useFrame((_, delta) => performer.update(delta));
  return <primitive object={model} />;
}

/** A room as it is drawn, whether it is on the board or still in hand. */
export interface DrawnRoom extends Pick<Tile, 'feature' | 'openings' | 'slope' | 'breaks'> {
  flooded?: boolean;
  roped?: boolean;
  rubble?: boolean;
}

/** What a room has besides its stone. */
export function FeatureDecor({ room, kit }: { room: DrawnRoom; kit: Kit }) {
  const { feature, slope, breaks, flooded = false, roped = false, rubble: blocked = false } = room;
  switch (feature) {
    case 'basin':
      return <Water flooded={flooded} />;
    case 'fault':
      return breaks && !blocked && <DiceOfFault faces={breaks} />;
    case 'ledge':
      return <Towards dir={slope ?? 0}>{roped && <Extra kit={kit} piece="ropeOfLedge" />}</Towards>;
    case 'slide':
      return (
        <Towards dir={slope ?? 0}>
          <Extra kit={kit} piece="stream" material={STREAM} />
          {roped && <Extra kit={kit} piece="ropeOfSlide" />}
        </Towards>
      );
    case 'skylight':
      return <Shaft />;
    default:
      return null;
  }
}

interface StateDecorProps {
  tile: Tile;
  /** The room as it was when it was first drawn. */
  before: Tile;
  toxic: boolean;
}

/** What happened to a room since it was found. */
export function StateDecor({ tile, before, toxic }: StateDecorProps) {
  return (
    <>
      {tile.rubble && <Fallen url={rubble} clip="Fall" old={before.rubble} />}
      {toxic && <Toxic />}
      {SIDES.filter((dir) => isOpen(tile.blasted, dir)).map((dir) => (
        <Towards key={dir} dir={dir}>
          <Fallen url={breach} clip="Burst" old={isOpen(before.blasted, dir)} />
        </Towards>
      ))}
    </>
  );
}
