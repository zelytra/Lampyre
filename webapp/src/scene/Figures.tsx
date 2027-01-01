import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { type Group, MathUtils, type Mesh } from 'three';
import { useExplorerName } from '../features/play/useExplorerName';
import { sameCell } from '../game/grid';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Prowler } from '../protocol/Prowler';
import { ROLE_COLOR } from '../shared/roleColor';
import { standingSpot, toWorld } from './layout';
import { flatDistance, glide } from './motion';
import { NameTag } from './NameTag';
import { Outfit } from './Outfit';
import { GLOW } from './palette';

const FIGURE = 1.15;

interface ExplorerFigureProps {
  explorer: Explorer;
  name: string;
  spot: [number, number];
  active: boolean;
  /** In a crowd the plates would cover each other: only whoever plays keeps theirs. */
  tagged: boolean;
}

function ExplorerFigure({ explorer, name, spot, active, tagged }: ExplorerFigureProps) {
  const figure = useRef<Group>(null);
  const body = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const stride = useRef(0);
  const color = ROLE_COLOR[explorer.role];
  const down = explorer.status === 'down';
  const taken = explorer.status === 'taken';
  const [x, y, z] = toWorld(explorer.pos, taken ? -3 : 0);
  const target = [x + spot[0], y, z + spot[1]];
  const start = useRef(target);

  useFrame(({ clock }, delta) => {
    if (!figure.current || !body.current) return;
    const { position } = figure.current;
    const left = flatDistance(position, target);
    if (left > 0.05) {
      const heading = Math.atan2(target[0] - position.x, target[2] - position.z);
      body.current.rotation.y = MathUtils.damp(body.current.rotation.y, heading, 10, delta);
    }
    glide(position, target, taken ? 1.6 : 5, delta);
    figure.current.visible = position.y > -2;
    const walking = left > 0.05 && !taken && !down;
    stride.current = MathUtils.damp(stride.current, walking ? 1 : 0, 9, delta);
    const step = Math.abs(Math.sin(clock.elapsedTime * 11)) * 0.06 * stride.current;
    body.current.position.y = MathUtils.damp(
      body.current.position.y,
      down ? 0.14 : step,
      12,
      delta,
    );
    body.current.rotation.z = MathUtils.damp(body.current.rotation.z, down ? 1.5 : 0, 6, delta);
    // Crouched and lamp off for as long as they hide.
    const height = explorer.hidden ? 0.62 : 1;
    body.current.scale.y = MathUtils.damp(body.current.scale.y, FIGURE * height, 8, delta);
    halo.current?.scale.setScalar(active ? 1.15 + Math.sin(clock.elapsedTime * 4) * 0.12 : 1);
  });

  return (
    <group ref={figure} position={start.current as [number, number, number]}>
      <mesh ref={halo} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.21, active ? 0.28 : 0.24, 28]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.95 : 0.5} />
      </mesh>
      <group ref={body} scale={FIGURE}>
        <Outfit role={explorer.role} stride={stride} lit={!down && !explorer.hidden} />
      </group>
      {tagged && !taken && <NameTag name={name} color={down ? '#ff7a70' : '#f1efe6'} />}
    </group>
  );
}

export function Explorers({ view }: { view: GameView }) {
  const { explorers, turn } = view;
  const nameOf = useExplorerName(view);
  return explorers.map((explorer) => {
    const together = explorers.filter(
      (other) => sameCell(other.pos, explorer.pos) && other.status !== 'taken',
    );
    return (
      <ExplorerFigure
        key={explorer.seat}
        explorer={explorer}
        name={nameOf(explorer.seat)}
        spot={standingSpot(Math.max(together.indexOf(explorer), 0), together.length)}
        active={explorer.seat === turn.seat}
        tagged={explorer.seat === turn.seat || together.length === 1}
      />
    );
  });
}

const LEGS = [0, 1, 2, 3, 4];

/** A shell on five stilts around a single pale ring: it has no face, only an opening. */
function ProwlerFigure({ prowler }: { prowler: Prowler }) {
  const figure = useRef<Group>(null);
  const shell = useRef<Group>(null);
  const [x, , z] = toWorld(prowler.pos);
  const target = [x - 0.1, 0, z + 0.1];
  const start = useRef([target[0], -1.2, target[2]]);

  useFrame(({ clock }, delta) => {
    if (!figure.current || !shell.current) return;
    const time = clock.elapsedTime + prowler.id;
    const { position } = figure.current;
    const walking = flatDistance(position, target) > 0.05;
    if (walking) {
      const heading = Math.atan2(target[0] - position.x, target[2] - position.z);
      figure.current.rotation.y = MathUtils.damp(figure.current.rotation.y, heading, 7, delta);
    }
    glide(position, target, 4, delta);
    shell.current.position.y =
      (prowler.dazed ? 0.55 : 0.82) + Math.sin(time * (walking ? 14 : 1.7)) * 0.04;
    shell.current.rotation.z = prowler.dazed ? Math.sin(time * 2.5) * 0.3 : 0;
  });

  return (
    <group ref={figure} position={start.current as [number, number, number]}>
      <group ref={shell}>
        <mesh scale={[0.36, 0.17, 0.42]} castShadow>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#17161d" flatShading roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.36]}>
          <torusGeometry args={[0.1, 0.022, 8, 20]} />
          <meshStandardMaterial
            color={GLOW.eye}
            emissive={prowler.dazed ? '#6a7f88' : '#ff8c6b'}
            emissiveIntensity={prowler.dazed ? 0.4 : 3}
          />
        </mesh>
        {LEGS.map((leg) => {
          const angle = (leg / LEGS.length) * Math.PI * 2 + 0.3;
          return (
            <group key={leg} rotation={[0, angle, 0]}>
              <mesh position={[0.4, -0.3, 0]} rotation={[0, 0, 0.35]} castShadow>
                <coneGeometry args={[0.03, 1.05, 5]} />
                <meshStandardMaterial color="#0f0f14" />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

export function Prowlers({ prowlers }: { prowlers: Prowler[] }) {
  return prowlers.map((prowler) => <ProwlerFigure key={prowler.id} prowler={prowler} />);
}
