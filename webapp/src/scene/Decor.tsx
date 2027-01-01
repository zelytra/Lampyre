import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DoubleSide,
  type Group,
  MathUtils,
  type Mesh,
  type MeshStandardMaterial,
  RingGeometry,
} from 'three';
import { prefersReducedMotion } from '../game/store';
import type { Feature } from '../protocol/Feature';
import type { Tile } from '../protocol/Tile';
import { randomFrom } from './layout';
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

function Shoring() {
  return (
    <group>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]} castShadow>
          <boxGeometry args={[0.1, 0.85, 0.1]} />
          <meshStandardMaterial color={TIMBER} />
        </mesh>
      ))}
      <mesh position={[0, 0.88, 0]} castShadow>
        <boxGeometry args={[1.35, 0.1, 0.13]} />
        <meshStandardMaterial color={TIMBER} />
      </mesh>
    </group>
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

function Hearth({ burning }: { burning: boolean }) {
  const flames = useRef<Group>(null);
  useFrame(({ clock }, delta) => {
    const group = flames.current;
    if (!group) return;
    const size = MathUtils.damp(group.scale.x, burning ? 1 : 0.001, 2, delta);
    group.scale.setScalar(size);
    group.children.forEach((flame, index) => {
      flame.scale.y = 1 + Math.sin(clock.elapsedTime * (5 + index) + index * 2) * 0.18;
    });
  });
  return (
    <group>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.44, 0.3, 0.32, 9]} />
        <meshStandardMaterial color="#39322f" flatShading />
      </mesh>
      <mesh position={[0, 0.325, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.02, 9]} />
        <meshStandardMaterial
          color={burning ? GLOW.flame : '#14100f'}
          emissive={GLOW.flame}
          emissiveIntensity={burning ? 1.5 : 0}
        />
      </mesh>
      <group ref={flames} position={[0, 0.34, 0]} scale={0.001}>
        {[
          [0, 0, 0.26, 0.85],
          [0.14, 0.08, 0.15, 0.55],
          [-0.13, 0.1, 0.14, 0.5],
          [0.02, -0.15, 0.13, 0.46],
        ].map(([x, z, width, height]) => (
          <mesh key={height} position={[x, height / 2, z]}>
            <coneGeometry args={[width, height, 7]} />
            <meshStandardMaterial
              color={GLOW.flame}
              emissive="#ff8a2b"
              emissiveIntensity={2.4}
              transparent
              opacity={0.88}
              flatShading
            />
          </mesh>
        ))}
      </group>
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

function Lantern() {
  const core = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (core.current) core.current.emissiveIntensity = 2.6 + Math.sin(clock.elapsedTime * 7) * 0.3;
  });
  return (
    <group position={[0.42, 0, -0.52]}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.018, 0.026, 0.6, 6]} />
        <meshStandardMaterial color={IRON} />
      </mesh>
      <mesh position={[0, 0.66, 0]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial ref={core} color={GLOW.flame} emissive={GLOW.flame} />
      </mesh>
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

/** What makes each kind of room recognizable at a glance, empty or not. */
export function FeatureDecor({
  feature,
  seed,
  tile,
}: {
  feature: Feature;
  seed: number;
  tile?: Tile;
}) {
  switch (feature) {
    case 'lift':
      return <Lift />;
    case 'basin':
      return <Water flooded={tile?.flooded ?? false} />;
    case 'fault':
      return <Cracks seed={seed} />;
    case 'spores':
      return <Mushrooms seed={seed} />;
    case 'den':
      return <Den />;
    case 'hearth':
      return <Hearth burning={tile?.burning ?? false} />;
    case 'skylight':
      return <Skylight seed={seed} />;
    case 'gallery':
      return null;
  }
}

/** What happened to a room since it was found. */
export function StateDecor({ tile, seed }: { tile: Tile; seed: number }) {
  return (
    <>
      {tile.lantern && <Lantern />}
      {tile.shored && <Shoring />}
      {tile.rubble && <Rubble seed={seed} />}
    </>
  );
}
