import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { DoubleSide, MathUtils, type Mesh, RingGeometry } from 'three';
import { isOpen, SIDES } from '../game/grid';
import { prefersReducedMotion } from '../game/store';
import type { Feature } from '../protocol/Feature';
import type { Tile } from '../protocol/Tile';
import { PIPS } from '../shared/pips';
import { angleOf, APOTHEM, randomFrom } from './layout';
import { GLOW } from './palette';
import { buildRubble, POOL_RADIUS } from './rock';

const TIMBER = '#8a6844';
const IRON = '#3a4045';

function Lift() {
  return (
    <group>
      <mesh position={[0, -0.035, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.78, 0.1, 12]} />
        <meshStandardMaterial color={TIMBER} flatShading />
      </mesh>
      {[0, 1, 2].map((post) => {
        const angle = (post * Math.PI * 2) / 3 + Math.PI / 6;
        return (
          <mesh
            key={post}
            position={[Math.cos(angle) * 0.7, 0.6, Math.sin(angle) * 0.7]}
            castShadow
          >
            <boxGeometry args={[0.07, 1.1, 0.07]} />
            <meshStandardMaterial color={TIMBER} />
          </mesh>
        );
      })}
      <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.7, 0.035, 6, 24]} />
        <meshStandardMaterial color={IRON} metalness={0.6} roughness={0.5} />
      </mesh>
      {[0.3, 0.24, 0.27].map((radius, coil) => (
        <mesh
          key={radius}
          position={[0.12, 0.04 + coil * 0.045, 0.3]}
          rotation={[Math.PI / 2 + coil * 0.08, 0, 0]}
        >
          <torusGeometry args={[radius, 0.024, 5, 20]} />
          <meshStandardMaterial color={IRON} metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 1.08, 0]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshStandardMaterial color={GLOW.flame} emissive={GLOW.flame} emissiveIntensity={2.5} />
      </mesh>
    </group>
  );
}

/** The pool of a basin, rippling, which swells over the whole room in a flood. */
function Water({ flooded }: { flooded: boolean }) {
  const water = useRef<Mesh>(null);
  const surface = useMemo(() => new RingGeometry(0.001, 1, 28, 7).rotateX(-Math.PI / 2), []);
  useEffect(() => () => surface.dispose(), [surface]);
  useFrame(({ clock }, delta) => {
    const mesh = water.current;
    if (!mesh) return;
    const width = MathUtils.damp(mesh.scale.x, flooded ? 1 : POOL_RADIUS, 2.5, delta);
    mesh.scale.set(width, 1, width);
    mesh.position.y = MathUtils.damp(mesh.position.y, flooded ? 0.17 : -0.02, 2.5, delta);
    const at = mesh.geometry.getAttribute('position');
    const time = prefersReducedMotion() ? 0 : clock.elapsedTime;
    for (let i = 0; i < at.count; i += 1) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      const swell = Math.sin(x * 9 + time * 1.7) + Math.cos(z * 8 - time * 1.3 + x * 3);
      at.setY(i, swell * (flooded ? 0.022 : 0.012));
    }
    at.needsUpdate = true;
  });
  return (
    <mesh ref={water} geometry={surface} scale={[POOL_RADIUS, 1, POOL_RADIUS]}>
      <meshStandardMaterial
        color={GLOW.water}
        emissive={GLOW.water}
        emissiveIntensity={0.22}
        flatShading
        transparent
        opacity={0.8}
        roughness={0.15}
        metalness={0.25}
      />
    </mesh>
  );
}

function Cracks({ seed }: { seed: number }) {
  const cracks = useMemo(() => {
    const random = randomFrom(seed + 5);
    return Array.from({ length: 6 }, (_, index) => ({
      angle: index * 1.05 + random() * 0.5,
      length: 0.45 + random() * 0.4,
    }));
  }, [seed]);
  return cracks.map(({ angle, length }) => (
    <mesh
      key={angle}
      position={[(Math.cos(angle) * length) / 2, 0.008, (Math.sin(angle) * length) / 2]}
      rotation={[0, -angle, 0]}
    >
      <boxGeometry args={[length, 0.012, 0.05]} />
      <meshStandardMaterial color="#1c1210" />
    </mesh>
  ));
}

/** Turns what it holds, drawn as if it went down to the east, towards `dir`. */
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
        <meshStandardMaterial color="#f0dfba" emissive="#f0dfba" emissiveIntensity={0.35} />
      </mesh>
      {PIPS[face].map(([x, y]) => (
        <mesh
          key={`${x}${y}`}
          position={[(x - 1) * PIP, 0.032, (y - 1) * PIP]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.03, 10]} />
          <meshBasicMaterial color="#2a1703" />
        </mesh>
      ))}
    </group>
  ));
}

/** Four tall stones that leave a slit at each end of the room. */
function Squeeze() {
  return [-0.74, 0.74].map((x) =>
    [-1, 1].map((side) => (
      <mesh
        key={side}
        position={[x, 0.42, side * 0.33]}
        rotation={[side * -0.16, x * 2, 0]}
        scale={[0.2, 0.62, 0.21]}
        castShadow
      >
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#6a7682" flatShading roughness={0.95} />
      </mesh>
    )),
  );
}

/** Two posts and the lines between them, over a drop or along a slope. */
function Rope({ from, to }: { from: number; to: number }) {
  return (
    <group>
      {[from, to].map((x) => (
        <mesh key={x} position={[x, 0.24, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.05, 0.5, 6]} />
          <meshStandardMaterial color={TIMBER} flatShading />
        </mesh>
      ))}
      {[0.16, 0.42].map((y) => (
        <mesh key={y} position={[(from + to) / 2, y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, to - from, 6]} />
          <meshStandardMaterial color="#e3cd9a" emissive="#e3cd9a" emissiveIntensity={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** A black gap across the room: nothing to walk on until a rope hangs over it. */
function Ledge({ seed, roped }: { seed: number; roped: boolean }) {
  const lips = useMemo(() => {
    const random = randomFrom(seed + 31);
    return Array.from({ length: 18 }, (_, index) => ({
      x: (index % 2 ? 0.76 : 0.32) + (random() - 0.5) * 0.07,
      z: -0.86 + Math.floor(index / 2) * 0.215,
      size: 0.07 + random() * 0.05,
    }));
  }, [seed]);
  return (
    <group>
      <mesh position={[0.54, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.46, 1.84]} />
        <meshBasicMaterial color="#010203" />
      </mesh>
      {lips.map(({ x, z, size }) => (
        <mesh key={`${x}${z}`} position={[x, 0.01, z]} scale={[size, size * 0.6, size * 1.3]}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8d977f" flatShading />
        </mesh>
      ))}
      {roped && <Rope from={0.24} to={0.86} />}
    </group>
  );
}

/** A polished slope, with arrows that go the way it goes down. */
function Slide({ roped }: { roped: boolean }) {
  return (
    <group>
      <mesh position={[0.1, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.9, 0.78]} />
        <meshStandardMaterial color="#8fb9c4" roughness={0.12} metalness={0.35} />
      </mesh>
      {[-0.5, 0, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.02, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.7]}>
          <cylinderGeometry args={[0.24, 0.24, 0.012, 3]} />
          <meshBasicMaterial color="#e9fbff" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
      {roped && (
        <group position={[0, 0, 0.44]}>
          <Rope from={-0.7} to={0.8} />
        </group>
      )}
    </group>
  );
}

/** Fallen blocks with sharp edges, everywhere but in the middle. */
function Boulders({ seed }: { seed: number }) {
  const blocks = useMemo(() => {
    const random = randomFrom(seed + 37);
    return Array.from({ length: 15 }, (_, index) => {
      const angle = index * 0.42 + random() * 0.2;
      const out = 0.42 + random() * 0.44;
      return {
        at: [Math.cos(angle) * out, 0.05, Math.sin(angle) * out] as const,
        turn: random() * 6,
        size: 0.1 + random() * 0.12,
      };
    });
  }, [seed]);
  return blocks.map(({ at, turn, size }) => (
    <mesh key={turn} position={[...at]} rotation={[turn, turn * 2, 0.5]} scale={size} castShadow>
      <tetrahedronGeometry args={[1.5, 0]} />
      <meshStandardMaterial color="#9a8f80" flatShading roughness={0.9} />
    </mesh>
  ));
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

function Mushrooms({ seed }: { seed: number }) {
  const mushrooms = useMemo(() => {
    const random = randomFrom(seed + 11);
    return Array.from({ length: 8 }, (_, index) => {
      const angle = index * 0.8 + random() * 0.4;
      const distance = 0.55 + random() * 0.25;
      return {
        at: [Math.cos(angle) * distance, 0, Math.sin(angle) * distance] as const,
        height: 0.14 + random() * 0.26,
        width: 0.07 + random() * 0.07,
      };
    });
  }, [seed]);
  return mushrooms.map(({ at, height, width }) => (
    <group key={at[0]} position={[...at]}>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[width * 0.25, width * 0.35, height, 6]} />
        <meshStandardMaterial color="#d9cfe8" />
      </mesh>
      <mesh position={[0, height, 0]}>
        <sphereGeometry args={[width, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color={GLOW.spores}
          emissive={GLOW.spores}
          emissiveIntensity={0.9}
          flatShading
        />
      </mesh>
    </group>
  ));
}

function Den() {
  return (
    <group>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.55, 20]} />
        <meshBasicMaterial color="#020304" />
      </mesh>
      {Array.from({ length: 9 }, (_, index) => {
        const angle = (index / 9) * Math.PI * 2;
        return (
          <group key={index} rotation={[0, -angle, 0]}>
            <mesh position={[0.58, 0.14, 0]} rotation={[0, 0, 0.55]} castShadow>
              <coneGeometry args={[0.07, 0.34 + (index % 3) * 0.09, 5]} />
              <meshStandardMaterial color="#4b4853" flatShading />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Daylight falling down a shaft, ferns where it lands, and a rope to climb. */
function Skylight({ seed }: { seed: number }) {
  const ferns = useMemo(() => {
    const random = randomFrom(seed + 23);
    return Array.from({ length: 14 }, (_, index) => ({
      turn: index * 0.45 + random() * 0.3,
      out: 0.5 + random() * 0.35,
      height: 0.16 + random() * 0.2,
    }));
  }, [seed]);
  return (
    <group>
      <mesh position={[0, 3, 0]}>
        <cylinderGeometry args={[0.34, 0.8, 6, 24, 1, true]} />
        <meshBasicMaterial
          color={GLOW.daylight}
          transparent
          opacity={0.13}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.8, 32]} />
        <meshBasicMaterial color={GLOW.daylight} transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <mesh position={[0, 3, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 6, 6]} />
        <meshStandardMaterial color="#c8b183" />
      </mesh>
      {ferns.map(({ turn, out, height }) => (
        <group key={turn} rotation={[0, turn, 0]}>
          <mesh position={[out, height / 2, 0]} rotation={[0, 0, -0.45]} castShadow>
            <coneGeometry args={[0.05, height, 4]} />
            <meshStandardMaterial color="#6f9a52" flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Rubble({ seed }: { seed: number }) {
  const heap = useRef<Mesh>(null);
  const geometry = useMemo(() => buildRubble(seed), [seed]);
  useFrame((_, delta) => {
    if (heap.current)
      heap.current.position.y = MathUtils.damp(heap.current.position.y, 0, 9, delta);
  });
  return (
    <mesh ref={heap} geometry={geometry} position={[0, 3, 0]} castShadow>
      <meshStandardMaterial vertexColors flatShading />
    </mesh>
  );
}

/** A room as it is drawn, whether it is on the board or still in hand. */
export interface DrawnRoom {
  feature: Feature;
  openings: number;
  slope: number | null;
  breaks: [number, number] | null;
  flooded?: boolean;
  roped?: boolean;
  rubble?: boolean;
}

/** What makes each kind of room recognizable at a glance, empty or not. */
export function FeatureDecor({ room, seed }: { room: DrawnRoom; seed: number }) {
  const { feature, slope, breaks, flooded = false, roped = false, rubble = false } = room;
  switch (feature) {
    case 'lift':
      return <Lift />;
    case 'basin':
      return <Water flooded={flooded} />;
    case 'fault':
      return (
        <>
          <Cracks seed={seed} />
          {breaks && !rubble && <DiceOfFault faces={breaks} />}
        </>
      );
    case 'spores':
      return <Mushrooms seed={seed} />;
    case 'den':
      return <Den />;
    case 'squeeze':
      return (
        <Towards dir={SIDES.find((dir) => isOpen(room.openings, dir)) ?? 0}>
          <Squeeze />
        </Towards>
      );
    case 'ledge':
      return (
        <Towards dir={slope ?? 0}>
          <Ledge seed={seed} roped={roped} />
        </Towards>
      );
    case 'slide':
      return (
        <Towards dir={slope ?? 0}>
          <Slide roped={roped} />
        </Towards>
      );
    case 'rough':
      return <Boulders seed={seed} />;
    case 'skylight':
      return <Skylight seed={seed} />;
    case 'gallery':
      return null;
  }
}

/** What happened to a room since it was found. */
export function StateDecor({ tile, seed, toxic }: { tile: Tile; seed: number; toxic: boolean }) {
  return (
    <>
      {tile.rubble && <Rubble seed={seed} />}
      {toxic && <Toxic />}
      {SIDES.filter((dir) => isOpen(tile.blasted, dir)).map((dir) => (
        <Towards key={dir} dir={dir}>
          <mesh position={[APOTHEM * 0.82, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.34, 9]} />
            <meshBasicMaterial color="#0c0a09" transparent opacity={0.75} depthWrite={false} />
          </mesh>
        </Towards>
      ))}
    </>
  );
}
