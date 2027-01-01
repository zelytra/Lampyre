import { useFrame } from '@react-three/fiber';
import { type RefObject, useRef } from 'react';
import type { Group } from 'three';
import type { Role } from '../protocol/Role';
import { ROLE_COLOR } from '../shared/roleColor';
import { GLOW } from './palette';

const WOOD = '#9a7650';
const LEATHER = '#4a3a2e';
const CLOTH = '#2f3a42';
const SKIN = '#c99f7c';

/** What each role carries: enough to tell them apart without reading a name. */
function Tool({ role }: { role: Role }) {
  switch (role) {
    case 'lamplighter':
      return (
        <group position={[0.2, 0.3, 0.05]}>
          <mesh>
            <cylinderGeometry args={[0.012, 0.012, 0.62, 5]} />
            <meshStandardMaterial color={WOOD} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial color={GLOW.flame} emissive={GLOW.flame} emissiveIntensity={2} />
          </mesh>
        </group>
      );
    case 'surveyor':
      return (
        <mesh position={[0.17, 0.3, 0.06]} rotation={[0.5, 0, 0.9]}>
          <cylinderGeometry args={[0.03, 0.045, 0.26, 8]} />
          <meshStandardMaterial color="#c9a24d" metalness={0.7} roughness={0.35} />
        </mesh>
      );
    case 'dowser':
      return (
        <group position={[0, 0.28, 0.19]} rotation={[Math.PI / 2.4, 0, 0]}>
          {[-0.5, 0.5].map((lean) => (
            <mesh key={lean} position={[lean * 0.13, -0.08, 0]} rotation={[0, 0, lean]}>
              <cylinderGeometry args={[0.012, 0.012, 0.22, 5]} />
              <meshStandardMaterial color={WOOD} />
            </mesh>
          ))}
          <mesh position={[0, 0.09, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.18, 5]} />
            <meshStandardMaterial color={WOOD} />
          </mesh>
        </group>
      );
    case 'timberer':
      return (
        <mesh position={[0, 0.42, -0.1]} rotation={[0, 0, Math.PI / 2 - 0.15]} castShadow>
          <boxGeometry args={[0.07, 0.72, 0.07]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      );
    case 'herbalist':
      return (
        <group position={[-0.17, 0.2, 0.04]}>
          <mesh>
            <sphereGeometry args={[0.08, 8, 6]} />
            <meshStandardMaterial color="#6d5638" flatShading />
          </mesh>
          <mesh position={[0, 0.1, 0]} rotation={[0, 0, 0.3]}>
            <coneGeometry args={[0.05, 0.14, 5]} />
            <meshStandardMaterial color={ROLE_COLOR.herbalist} flatShading />
          </mesh>
        </group>
      );
    case 'whistler':
      return (
        <mesh position={[0.05, 0.44, 0.17]} rotation={[1.3, 0, -0.3]}>
          <coneGeometry args={[0.06, 0.22, 8, 1, true]} />
          <meshStandardMaterial color="#d8c9a3" side={2} />
        </mesh>
      );
  }
}

/** A headgear per role: seen from above, it is what tells two explorers apart. */
function Hat({ role }: { role: Role }) {
  const felt = <meshStandardMaterial color={ROLE_COLOR[role]} flatShading roughness={0.8} />;
  switch (role) {
    case 'lamplighter':
      return (
        <mesh position={[0, 0.62, -0.03]} rotation={[-0.25, 0, 0]} castShadow>
          <coneGeometry args={[0.13, 0.3, 7]} />
          {felt}
        </mesh>
      );
    case 'surveyor':
      return (
        <group position={[0, 0.55, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.2, 0.2, 0.02, 12]} />
            {felt}
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.08, 0.11, 0.1, 9]} />
            {felt}
          </mesh>
        </group>
      );
    case 'dowser':
      return (
        <mesh position={[0, 0.58, 0]} castShadow>
          <coneGeometry args={[0.22, 0.14, 10]} />
          {felt}
        </mesh>
      );
    case 'timberer':
      return (
        <group position={[0, 0.55, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.2, 0.09, 0.2]} />
            {felt}
          </mesh>
          <mesh position={[0, -0.03, 0.13]}>
            <boxGeometry args={[0.18, 0.02, 0.09]} />
            {felt}
          </mesh>
        </group>
      );
    case 'herbalist':
      return [0, 1, 2, 3, 4].map((leaf) => (
        <group key={leaf} rotation={[0, (leaf / 5) * Math.PI * 2, 0]}>
          <mesh position={[0, 0.56, 0.08]} rotation={[1.15, 0, 0]} castShadow>
            <coneGeometry args={[0.07, 0.22, 4]} />
            {felt}
          </mesh>
        </group>
      ));
    case 'whistler':
      return (
        <group>
          <mesh position={[0.03, 0.56, 0]} scale={[1, 0.4, 1]} castShadow>
            <icosahedronGeometry args={[0.15, 0]} />
            {felt}
          </mesh>
          <mesh position={[0.06, 0.66, -0.1]} rotation={[-0.6, 0, -0.3]}>
            <coneGeometry args={[0.025, 0.24, 4]} />
            <meshStandardMaterial color="#efe6d2" flatShading />
          </mesh>
        </group>
      );
  }
}

interface OutfitProps {
  role: Role;
  /** From 0, standing, to 1, walking. */
  stride: RefObject<number>;
  /** Whether the lantern on the back burns: it goes out with its bearer. */
  lit: boolean;
}

/** An explorer in a long coat, carrying a small lantern on the back the way a firefly does. */
export function Outfit({ role, stride, lit }: OutfitProps) {
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const arm = useRef<Group>(null);
  const color = ROLE_COLOR[role];
  const wide = role === 'timberer' ? 1.2 : 1;

  useFrame(({ clock }) => {
    const swing = Math.sin(clock.elapsedTime * 11) * 0.75 * stride.current;
    if (left.current) left.current.rotation.x = swing;
    if (right.current) right.current.rotation.x = -swing;
    if (arm.current) arm.current.rotation.x = swing * 0.8;
  });

  return (
    <>
      {[
        { side: -0.065, leg: left },
        { side: 0.065, leg: right },
      ].map(({ side, leg }) => (
        <group key={side} ref={leg} position={[side, 0.17, 0]}>
          <mesh position={[0, -0.07, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.03, 0.16, 6]} />
            <meshStandardMaterial color={CLOTH} flatShading />
          </mesh>
          <mesh position={[0, -0.15, 0.02]} castShadow>
            <boxGeometry args={[0.065, 0.04, 0.11]} />
            <meshStandardMaterial color={LEATHER} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.27, 0]} scale={[wide, 1, 0.82]} castShadow>
        <cylinderGeometry args={[0.085, 0.16, 0.28, 8]} />
        <meshStandardMaterial color={CLOTH} flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.37, 0]} scale={[wide, 1, 0.9]} castShadow>
        <coneGeometry args={[0.17, 0.16, 8]} />
        <meshStandardMaterial color={color} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.215, 0]} scale={[wide, 1, 0.82]}>
        <cylinderGeometry args={[0.127, 0.137, 0.03, 8]} />
        <meshStandardMaterial color={LEATHER} />
      </mesh>
      <mesh position={[-0.15 * wide, 0.28, 0.06]} rotation={[-0.7, 0, -0.25]} castShadow>
        <cylinderGeometry args={[0.03, 0.035, 0.18, 6]} />
        <meshStandardMaterial color={CLOTH} flatShading />
      </mesh>
      <group ref={arm} position={[0.14 * wide, 0.36, 0]}>
        <mesh position={[0.02, -0.08, 0.02]} rotation={[-0.2, 0, 0.25]} castShadow>
          <cylinderGeometry args={[0.03, 0.035, 0.18, 6]} />
          <meshStandardMaterial color={CLOTH} flatShading />
        </mesh>
      </group>
      <mesh position={[0, 0.48, 0.01]} castShadow>
        <icosahedronGeometry args={[0.09, 1]} />
        <meshStandardMaterial color={SKIN} flatShading />
      </mesh>
      <Hat role={role} />
      <mesh position={[0, 0.3, -0.17]} castShadow>
        <octahedronGeometry args={[0.065, 0]} />
        <meshStandardMaterial
          color={GLOW.flame}
          emissive={GLOW.flame}
          emissiveIntensity={lit ? 2.4 : 0.05}
        />
      </mesh>
      <Tool role={role} />
    </>
  );
}
