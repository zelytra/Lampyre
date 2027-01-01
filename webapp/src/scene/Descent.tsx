import { useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { type Group, MathUtils, type Mesh, Object3D, type PointLight } from 'three';
import type { Explorer } from '../protocol/Explorer';
import { randomFrom } from './layout';
import { preloadModel, useDressedActor, useGrain, useModel } from './model';
import descent from './models/descent.glb?url';
import explorersModel from './models/explorers.glb?url';
import grain from './models/rooms-rock.webp';
import { GLOW } from './palette';
import { buildPiece, kitOf } from './rock';
import { SKINS } from './skins';
import { breath, layGrain, STONE } from './stone';

preloadModel(descent);

/** When, in seconds: the first strands break, the last one does, the lift is at the bottom. */
const STRANDS = 1.3;
const BREAKS = 1.7;
const LANDS = 2.75;

/** As they are in `blender/lampyre/descent.py`. */
const RING = 2;
const STRETCH = 5;
const FLOOR = 1;

const PACE = 0.9;
const GRAVITY = 15;

/** Where it is seen from. */
const EYE = { x: 1.35, z: 3.5 };
const ASKEW = Math.atan2(EYE.x, EYE.z);

/** In two rows, each in the gap left by those in front: nobody is hidden. */
function rowSpot(index: number, total: number): [number, number] {
  const aside = (index / Math.max(total - 1, 1) - 0.5) * 0.95;
  const ahead = index % 2 ? -0.3 : 0.3;
  const [cos, sin] = [Math.cos(ASKEW), Math.sin(ASKEW)];
  return [aside * cos + ahead * sin, ahead * cos - aside * sin];
}

/** How far the lift has gone down, for the walls to go by. */
function depthAt(time: number) {
  const fall = Math.max(time - BREAKS, 0);
  return PACE * Math.min(time, STRANDS) + (GRAVITY * fall * fall) / 2;
}

interface PassengerProps {
  explorer: Explorer;
  spot: [number, number];
  time: RefObject<number>;
}

function Passenger({ explorer: { role, seat }, spot: [x, z], time }: PassengerProps) {
  const { model, glow, performer } = useDressedActor(explorersModel, role, SKINS[role]);
  const body = useRef<Group>(null);
  const staggered = useRef(false);
  useEffect(() => {
    for (const material of glow) material.emissiveIntensity = 2.4;
  }, [glow]);
  useFrame((_, delta) => {
    const now = time.current;
    if (now > BREAKS + seat * 0.03) performer.rest('Taken', { speed: 1.5, urgent: true });
    else if (now > STRANDS && !staggered.current) {
      staggered.current = true;
      performer.act('Fall');
    } else performer.rest('Idle');
    performer.update(Math.min(delta, 0.07));
    // Nothing holds them to the deck any more.
    const loose = MathUtils.smoothstep(now, BREAKS, BREAKS + 0.5);
    body.current?.position.set(x, loose * (0.13 + 0.05 * Math.sin(now * 7 + seat * 2)), z);
    body.current?.rotation.set(0, ASKEW - x * 0.7, loose * 0.16 * Math.sin(now * 5 + seat * 1.7));
  });
  return (
    <group ref={body} scale={0.95}>
      <primitive object={model} />
    </group>
  );
}

/** What flies off the cable as its strands give way. */
function Sparks({ time, from }: { time: RefObject<number>; from: number }) {
  const cloud = useRef<Group>(null);
  const grains = useMemo(() => {
    const random = randomFrom(Math.round(from * 100));
    return Array.from({ length: 12 }, () => ({
      x: (random() - 0.5) * 2.4,
      y: random() * 2.2,
      z: (random() - 0.5) * 2.4,
      size: 0.007 + random() * 0.01,
    }));
  }, [from]);
  useFrame(() => {
    const age = time.current - from;
    if (!cloud.current) return;
    cloud.current.visible = age > 0 && age < 0.55;
    cloud.current.children.forEach((spark, index) => {
      const { x, y, z } = grains[index];
      spark.position.set(x * age, y * age - 3.5 * age * age, z * age);
    });
  });
  return (
    <group ref={cloud} position={[0, RING + 0.05, 0]} visible={false}>
      {grains.map(({ size }, index) => (
        <mesh key={index}>
          <icosahedronGeometry args={[size, 0]} />
          <meshBasicMaterial color={GLOW.flame} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * How a game starts: the team goes down in the lift, the cable breaks, and the shaft rushes by.
 * It ends in the dark, at the bottom.
 */
export function Descent({ explorers, onLanded }: { explorers: Explorer[]; onLanded: () => void }) {
  const { scene } = useModel(descent);
  layGrain(useGrain(grain));
  const { cage, cable, shaft } = useMemo(() => {
    const kit = kitOf(scene);
    return {
      cage: buildPiece(kit, 'cage'),
      cable: buildPiece(kit, 'cable'),
      shaft: buildPiece(kit, 'shaft'),
    };
  }, [scene]);
  const camera = useThree((state) => state.camera);
  const aspect = useThree(({ size }) => size.width / size.height);
  const time = useRef(0);
  const lift = useRef<Group>(null);
  const walls = useRef<Group>(null);
  const line = useRef<Mesh>(null);
  const lamp = useRef<PointLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const landed = useRef(false);

  useFrame((_, delta) => {
    // The first pictures are slow to come: the fall does not skip what they miss.
    const step = Math.min(delta, 0.07);
    time.current += step;
    breath.value += step;
    const now = time.current;
    const fall = Math.max(now - BREAKS, 0);
    const strain = MathUtils.smoothstep(now, STRANDS - 0.5, STRANDS);
    const given = MathUtils.smoothstep(now, STRANDS, STRANDS + 0.12);
    const shake = (strain * 0.006 + given * 0.012 + fall * 0.05) * Math.sin(now * 61);

    walls.current?.position.setY((depthAt(now) % STRETCH) - FLOOR);
    lift.current?.position.set(
      Math.sin(now * 1.7) * 0.03 + shake,
      -0.13 * given - 0.75 * fall * fall,
      shake * 0.6,
    );
    lift.current?.rotation.set(
      -0.05 * given + 0.06 * Math.sin(fall * 6),
      0,
      Math.sin(now * 1.7) * 0.012 + 0.13 * given + 0.1 * Math.sin(fall * 5),
    );
    // Rid of its load, the cable whips back up.
    line.current?.position.set(Math.sin(fall * 22) * 0.12, RING + 0.05 + fall * 9, 0);
    line.current?.rotation.set(0, 0, Math.sin(fall * 17) * 0.09);
    if (lamp.current) {
      const flicker = given * (Math.sin(now * 47) * Math.sin(now * 29) > 0 ? 0.85 : 0);
      lamp.current.intensity = fall > 0.15 ? 0 : 2.6 * (1 - flicker);
    }

    const back = Math.max(1, 0.85 / aspect);
    const near = 1 - 0.1 * MathUtils.smoothstep(now, 0, STRANDS);
    const away = back * near;
    camera.position.set(EYE.x * away + shake, 0.75 - 0.3 * fall, EYE.z * away + shake);
    camera.lookAt(shake * 2, 1 - 0.55 * fall * fall, 0);
    camera.rotateZ(-0.05 * given + shake);

    if (now > LANDS && !landed.current) {
      landed.current = true;
      onLanded();
    }
  });

  return (
    <>
      <hemisphereLight args={['#5aa6cc', '#0a2233']} intensity={0.35} />
      {/* What is left of the day, far above. */}
      <spotLight
        position={[0.9, 7, 1.6]}
        target={target}
        angle={0.5}
        penumbra={1}
        decay={0.8}
        intensity={22}
        color={GLOW.daylight}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0015}
        shadow-normalBias={0.02}
      />
      <primitive object={target} />
      <pointLight position={[-1.5, 0.6, -1.3]} intensity={5} distance={5} color={GLOW.mould} />
      <pointLight position={[0.7, 1.5, 1.9]} intensity={2.4} distance={4.5} color={GLOW.lamp} />
      <group ref={walls}>
        {[-2, -1, 0, 1].map((index) => (
          <mesh
            key={index}
            geometry={shaft}
            material={STONE}
            position={[0, index * STRETCH, 0]}
            receiveShadow
          />
        ))}
      </group>
      <mesh ref={line} geometry={cable} material={STONE} />
      <group ref={lift}>
        <mesh geometry={cage} material={STONE} castShadow receiveShadow />
        <pointLight
          ref={lamp}
          position={[-0.3, 1.1, -0.35]}
          intensity={2.6}
          distance={3}
          color={GLOW.flame}
        />
        {explorers.map((explorer, index) => (
          <Passenger
            key={explorer.seat}
            explorer={explorer}
            spot={rowSpot(index, explorers.length)}
            time={time}
          />
        ))}
        <Sparks time={time} from={STRANDS} />
        <Sparks time={time} from={BREAKS} />
      </group>
    </>
  );
}
