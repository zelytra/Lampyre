import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { MathUtils, Object3D, type PointLight } from 'three';
import { activeExplorer } from '../game/selectors';
import type { GameView } from '../protocol/GameView';
import { type Point, toWorld } from './layout';
import { GLOW } from './palette';

interface Source {
  at: Point;
  color: string;
  power: number;
}

/**
 * Eight lanterns at most on the board, four hearths, the lift, the skylight and one headlamp. The lights are
 * mounted once and for all: adding one to a scene makes every material recompile, which shows.
 */
const POOL = Array.from({ length: 15 }, (_, index) => index);

function sourcesOf(view: GameView): Source[] {
  const sources: Source[] = [];
  const me = activeExplorer(view);
  if (me && me.status !== 'ascended') {
    sources.push({ at: toWorld(me.pos, 1.5), color: '#ffe2b0', power: 7 });
  }
  for (const tile of view.tiles) {
    if (tile.burning) sources.push({ at: toWorld(tile.pos, 1.3), color: '#ff9440', power: 16 });
    else if (tile.feature === 'lift') {
      sources.push({ at: toWorld(tile.pos, 1.4), color: GLOW.flame, power: 7 });
    } else if (tile.feature === 'skylight') {
      sources.push({ at: toWorld(tile.pos, 2), color: GLOW.daylight, power: 20 });
    } else if (tile.lantern) {
      sources.push({ at: toWorld(tile.pos, 1.1), color: GLOW.flame, power: 9 });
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
      <hemisphereLight args={['#7fa3b5', '#1a1512', 0.75]} />
      {/* It follows whoever plays: the board outgrows what one shadow map can cover. */}
      <group position={me ? toWorld(me.pos) : [0, 0, 0]}>
        <directionalLight
          position={[6, 14, 4]}
          target={target}
          intensity={0.85}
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
          distance={6}
          decay={1.6}
        />
      ))}
    </>
  );
}
