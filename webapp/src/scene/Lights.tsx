import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { MathUtils, Object3D, type PointLight, type SpotLight } from 'three';
import { cellKey } from '../game/grid';
import { activeExplorer, activeSeat } from '../game/selectors';
import type { GameView } from '../protocol/GameView';
import { type Point, toWorld } from './layout';
import { GLOW } from './palette';

interface Source {
  at: Point;
  color: string;
  power: number;
}

/** High enough above the hats for them not to take all the light from the floor. */
const LAMP = 2;
/** Away from the rope that hangs in the middle of the skylight. */
const ASIDE = 0.6;

/**
 * Six headlamps at most, the lift and the skylight. The lights are mounted once and for all: adding
 * one to a scene makes every material recompile, which shows.
 */
const POOL = Array.from({ length: 8 }, (_, index) => index);

/** Once the lamps are dead, whoever plays keeps an ember to be found by. */
const isDark = (view: GameView) => view.card?.echo === 'dark';

function sourcesOf(view: GameView): Source[] {
  const sources: Source[] = [];
  const dark = isDark(view);
  // One light for a room, however many lamps it holds: added up, they would burn the picture out.
  const lamps = new Map<string, Source>();
  for (const { seat, pos, status, hidden } of view.explorers) {
    const active = seat === activeSeat(view);
    if (status !== 'standing' || hidden || (dark && !active)) continue;
    const power = (lamps.get(cellKey(pos))?.power ?? 2.6) + (active ? 1 : 0.6);
    const color = dark ? GLOW.ember : GLOW.lamp;
    const [x, y, z] = toWorld(pos, LAMP);
    lamps.set(cellKey(pos), { at: [x + ASIDE, y, z + ASIDE], color, power: dark ? 2 : power });
  }
  sources.push(...lamps.values());
  for (const { feature, pos } of view.tiles) {
    if (feature === 'lift' && !dark) {
      sources.push({ at: toWorld(pos, LAMP), color: GLOW.flame, power: 3 });
    } else if (feature === 'skylight') {
      // Beside the rope, which it would burn white.
      const [x, y, z] = toWorld(pos, 2.2);
      sources.push({ at: [x + 0.7, y, z + 0.7], color: GLOW.daylight, power: 7 });
    }
  }
  return sources;
}

export function Lights({ view }: { view: GameView }) {
  const lights = useRef<(PointLight | null)[]>([]);
  const sources = sourcesOf(view);
  const beam = useRef<SpotLight>(null);
  const [target] = useState(() => new Object3D());
  const me = activeExplorer(view);
  const [x, , z] = me ? toWorld(me.pos) : [0, 0, 0];
  const lit = me?.status === 'standing' && !me.hidden;
  const power = !lit ? 0 : isDark(view) ? 9 : 26;
  useFrame(({ clock }, delta) => {
    if (beam.current) {
      // The lamp of whoever plays, seen from above: it is the one that casts shadows.
      target.position.x = MathUtils.damp(target.position.x, x, 4, delta);
      target.position.z = MathUtils.damp(target.position.z, z, 4, delta);
      beam.current.position.set(target.position.x + 0.9, 3.1, target.position.z + 1);
      beam.current.intensity = MathUtils.damp(beam.current.intensity, power, 4, delta);
      beam.current.color.set(isDark(view) ? GLOW.ember : GLOW.lamp);
    }
    lights.current.forEach((light, index) => {
      if (!light) return;
      const source = sources[index];
      const flicker = 1 + Math.sin(clock.elapsedTime * 8 + index * 3) * 0.05;
      light.intensity = MathUtils.damp(light.intensity, (source?.power ?? 0) * flicker, 5, delta);
      if (source) {
        light.position.set(...source.at);
        light.color.set(source.color);
      }
    });
  });
  return (
    <>
      <hemisphereLight args={['#5aa6cc', '#0a2233']} intensity={isDark(view) ? 0.1 : 0.17} />
      <directionalLight
        position={[6, 14, 4]}
        intensity={isDark(view) ? 0.06 : 0.13}
        color="#9fd2ea"
      />
      <spotLight
        ref={beam}
        target={target}
        angle={0.72}
        penumbra={0.9}
        distance={9}
        decay={1.2}
        intensity={0}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-bias={-0.0015}
        shadow-normalBias={0.02}
      />
      <primitive object={target} />
      {POOL.map((index) => (
        <pointLight
          key={index}
          ref={(light) => {
            lights.current[index] = light;
          }}
          intensity={0}
          distance={4.6}
          decay={1.7}
        />
      ))}
    </>
  );
}
