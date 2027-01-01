import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture,
  type DirectionalLight,
  type HemisphereLight,
  MathUtils,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { Cell } from '../protocol/Cell';
import { randomFrom, TABLE, toWorld } from './layout';
import { TABLE_TOP } from './palette';

const WIDE = 160;
const WEAVE = 256;

/** The short hair of the cloth, drawn once and repeated. */
function weave() {
  const canvas = document.createElement('canvas');
  canvas.width = WEAVE;
  canvas.height = WEAVE;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = TABLE_TOP;
  pen.fillRect(0, 0, WEAVE, WEAVE);
  const random = randomFrom(3);
  for (let hair = 0; hair < 5200; hair += 1) {
    const [x, y, angle] = [random() * WEAVE, random() * WEAVE, random() * Math.PI];
    pen.strokeStyle = random() > 0.5 ? 'rgb(120 200 235 / 6%)' : 'rgb(0 0 0 / 14%)';
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(angle) * 5, y + Math.sin(angle) * 5);
    pen.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(WIDE / 3);
  texture.anisotropy = 8;
  return texture;
}

/** The cloth everything lies on. */
export function Cloth() {
  const cloth = useMemo(weave, []);
  useEffect(() => () => cloth.dispose(), [cloth]);
  return (
    <mesh position={[0, TABLE, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[WIDE, WIDE]} />
      <meshStandardMaterial map={cloth} roughness={1} />
    </mesh>
  );
}

/** From the light over the table to what it lights. */
const LAMP = [-4.5, 11, 4.5] as const;
/** A cold light from above. The ground of the rooms has some of its own: see `Rooms.tsx`. */
const AROUND = 0.95;
const ABOVE = 1.55;
/** What is left of it once the lamps of the explorers are dead. */
const DIM = 0.34;

/** The lamp of the room the game is played in. It follows the play, for its shadows to stay sharp. */
export function Lamp({ focus, dark }: { focus: Cell; dark: boolean }) {
  const lamp = useRef<DirectionalLight>(null);
  const around = useRef<HemisphereLight>(null);
  const [target] = useState(() => new Object3D());
  const [x, , z] = toWorld(focus);
  useFrame((_, delta) => {
    if (!lamp.current || !around.current) return;
    const power = dark ? DIM : 1;
    target.position.set(x, 0, z);
    lamp.current.position.set(x + LAMP[0], LAMP[1], z + LAMP[2]);
    lamp.current.intensity = MathUtils.damp(lamp.current.intensity, ABOVE * power, 3, delta);
    around.current.intensity = MathUtils.damp(around.current.intensity, AROUND * power, 3, delta);
  });
  return (
    <>
      <hemisphereLight ref={around} args={['#bfe4ff', '#0f2a3c']} intensity={AROUND} />
      <directionalLight
        ref={lamp}
        target={target}
        color="#dff1ff"
        intensity={ABOVE}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
      />
      <primitive object={target} />
    </>
  );
}
