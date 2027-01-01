import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { MathUtils, Object3D, type PointLight } from 'three';
import { cellKey } from '../game/grid';
import { activeExplorer } from '../game/selectors';
import type { GameView } from '../protocol/GameView';
import { type Point, toWorld } from './layout';
import { GLOW } from './palette';

interface Source {
  at: Point;
  color: string;
  power: number;
}

/** High enough above the hats for them not to take all the light from the floor. */
const LAMP = 2.4;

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
    const active = seat === view.turn.seat;
    if (status !== 'standing' || hidden || (dark && !active)) continue;
    const power = (lamps.get(cellKey(pos))?.power ?? 8) + (active ? 9 : 1.5);
    const color = dark ? '#ff7a5c' : '#ffe2b0';
    lamps.set(cellKey(pos), { at: toWorld(pos, LAMP), color, power: dark ? 8 : power });
  }
  sources.push(...lamps.values());
  for (const { feature, pos } of view.tiles) {
    if (feature === 'lift' && !dark) {
      sources.push({ at: toWorld(pos, LAMP), color: GLOW.flame, power: 10 });
    } else if (feature === 'skylight') {
      sources.push({ at: toWorld(pos, 2), color: GLOW.daylight, power: 20 });
    }
  }
  return sources;
}

export function Lights({ view }: { view: GameView }) {
  const lights = useRef<(PointLight | null)[]>([]);
  const sources = sourcesOf(view);
  const me = activeExplorer(view);
  const [target] = useState(() => new Object3D());
  useFrame(({ clock }, delta) => {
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
      <hemisphereLight args={['#7fa3b5', '#1a1512']} intensity={isDark(view) ? 0.55 : 0.75} />
      {/* It follows whoever plays: the board outgrows what one shadow map can cover. */}
      <group position={me ? toWorld(me.pos) : [0, 0, 0]}>
        <directionalLight
          position={[6, 14, 4]}
          target={target}
          intensity={isDark(view) ? 0.5 : 0.85}
          color="#a9c8dc"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-16}
          shadow-camera-right={16}
          shadow-camera-top={16}
          shadow-camera-bottom={-16}
          shadow-bias={-0.0006}
        />
        <primitive object={target} />
      </group>
      {POOL.map((index) => (
        <pointLight
          key={index}
          ref={(light) => {
            lights.current[index] = light;
          }}
          intensity={0}
          distance={7}
          decay={1.6}
        />
      ))}
    </>
  );
}
