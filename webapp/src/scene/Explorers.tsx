import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type Group, MathUtils, type Mesh } from 'three';
import { useExplorerName } from '../features/play/useExplorerName';
import { sameCell, tileAt } from '../game/grid';
import type { Cue } from '../game/store';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import { ROLE_COLOR } from '../shared/roleColor';
import { gestureOf, headingTo, restOf } from './gestures';
import { footing, standingSpot, toWorld } from './layout';
import { preloadModel, useDressedActor } from './model';
import explorers from './models/explorers.glb?url';
import { flatDistance, turn, walk, wrapped } from './motion';
import { NameTag } from './NameTag';
import { SKINS } from './skins';

preloadModel(explorers);

/** The models stand one unit tall without their helmets. */
const FIGURE = 0.95;
const PACE = 2.5;
/** How fast the run is played for the feet to keep up with that pace. */
const CADENCE = 1.6;
/** How far down one stands in a basin, dry or under water. */
const WADE = -0.12;
/** At rest they half turn to the camera: a face tells more than a back. */
const AWAY = 0.35;

interface ExplorerFigureProps {
  explorer: Explorer;
  view: GameView;
  cue: Cue | null;
  name: string;
  spot: [number, number];
  active: boolean;
  /** In a crowd the plates would cover each other: only whoever plays keeps theirs. */
  tagged: boolean;
}

function ExplorerFigure(props: ExplorerFigureProps) {
  const { explorer, view, cue, name, spot, active, tagged } = props;
  const { role } = explorer;
  const { model, glow, performer } = useDressedActor(explorers, role, SKINS[role]);
  const figure = useRef<Group>(null);
  const body = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const heading = useRef(0);
  const color = ROLE_COLOR[role];
  const { status, hidden, pos, seat } = explorer;
  const taken = status === 'taken';
  const room = tileAt(view.tiles, pos);
  const wading = room?.feature === 'basin';
  const [x, , z] = toWorld(pos);
  const [dx, dz] = footing(spot, room);
  const target = [x + dx, taken ? -3 : wading ? WADE : 0, z + dz] as const;
  const start = useRef([...target] as [number, number, number]);

  const gesture = cue && gestureOf(cue.event, view);
  const move = gesture?.seat === seat ? gesture.move : null;
  const towards = move && gesture ? headingTo(pos, gesture.towards) : null;
  const beat = cue?.id;
  useEffect(() => {
    if (!move) return;
    performer.act(move);
    if (towards !== null) heading.current = towards;
  }, [performer, move, towards, beat]);

  // Somebody who was already down when the page opened does not fall again.
  const before = useRef(status);
  useEffect(() => {
    if (before.current === 'standing' && status === 'down') performer.act('Fall');
    if (before.current === 'down' && status === 'standing') performer.act('Rise');
    before.current = status;
  }, [performer, status]);

  const lit = status === 'standing' && !hidden;
  useEffect(() => {
    for (const material of glow) material.emissiveIntensity = lit ? 2.4 : 0.04;
  }, [glow, lit]);

  useFrame(({ clock }, delta) => {
    if (!figure.current || !body.current) return;
    const { position } = figure.current;
    const upright = status === 'standing';
    if (flatDistance(position, target) > 0.05)
      heading.current = Math.atan2(target[0] - position.x, target[2] - position.z);
    const moving = walk(position, target, PACE, delta) > 0.02 && upright;
    position.y = MathUtils.damp(position.y, target[1], taken ? 1.6 : 8, delta);
    figure.current.visible = position.y > -2;

    const rest = restOf(explorer, view, moving);
    performer.rest(rest, {
      speed: rest === 'Run' ? CADENCE : 1,
      urgent: moving || taken,
      fade: upright ? undefined : 0.3,
    });
    performer.update(delta);
    const acting = moving || performer.playing !== rest;
    const facing = acting ? heading.current : wrapped(heading.current) * AWAY;
    body.current.rotation.y = turn(body.current.rotation.y, facing, 10, delta);
    halo.current?.scale.setScalar(active ? 1.15 + Math.sin(clock.elapsedTime * 4) * 0.12 : 1);
  });

  return (
    <group ref={figure} position={start.current}>
      <mesh ref={halo} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.21, active ? 0.28 : 0.24, 28]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.95 : 0.5} />
      </mesh>
      <group ref={body} scale={FIGURE}>
        <primitive object={model} />
      </group>
      {tagged && !taken && (
        <NameTag name={name} color={status === 'down' ? '#ff7a70' : '#f1efe6'} />
      )}
    </group>
  );
}

export function Explorers({ view, cue }: { view: GameView; cue: Cue | null }) {
  const nameOf = useExplorerName(view);
  return view.explorers.map((explorer) => {
    const together = view.explorers.filter(
      (other) => sameCell(other.pos, explorer.pos) && other.status !== 'taken',
    );
    const active = explorer.seat === view.turn.seat;
    const hunted = view.prowlers.some(({ pos }) => sameCell(pos, explorer.pos));
    return (
      <ExplorerFigure
        key={explorer.seat}
        explorer={explorer}
        view={view}
        cue={cue}
        name={nameOf(explorer.seat)}
        spot={standingSpot(Math.max(together.indexOf(explorer), 0), together.length, hunted)}
        active={active}
        tagged={active || together.length === 1}
      />
    );
  });
}
