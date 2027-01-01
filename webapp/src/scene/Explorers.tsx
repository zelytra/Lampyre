import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Group, MathUtils, type Mesh } from 'three';
import { useExplorerName } from '../features/play/useExplorerName';
import type { Opening } from '../features/play/useOpening';
import { sameCell, tileAt } from '../game/grid';
import { activeSeat } from '../game/selectors';
import type { Cue } from '../game/store';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import { ROLE_COLOR } from '../shared/roleColor';
import { gestureOf, headingTo, restOf } from './gestures';
import { footing, groundAt, inFile, outOf, type Spot, standingSpot, toWorld } from './layout';
import { preloadModel, useDressedActor } from './model';
import explorers from './models/explorers.glb?url';
import { glide, travel, turn, wrapped } from './motion';
import { NameTag } from './NameTag';
import { SKINS } from './skins';

preloadModel(explorers);

/** The models stand one unit tall without their helmets. */
const FIGURE = 0.95;
const PACE = 2.5;
/** How fast the run is played for the feet to keep up with that pace. */
const CADENCE = 1.6;
/** The same for the steps taken sideways between two walls. */
const SHUFFLE = 1.5;
/** How far down one stands in a basin, dry or under water. */
const WADE = -0.12;
/** How far from the rock the body of somebody who climbs is. */
const HANG = 0.15;
/** At rest they half turn to the camera: a face tells more than a back. */
const AWAY = 0.35;
/** The fall throws them around the lift. They come round one after the other, in milliseconds. */
const THROWN = 1.35;
const FIRST_UP = 300;
const NEXT_UP = 100;

interface ExplorerFigureProps {
  explorer: Explorer;
  view: GameView;
  cue: Cue | null;
  name: string;
  spot: Spot;
  active: boolean;
  /** In a crowd the plates would cover each other: only whoever plays keeps theirs. */
  tagged: boolean;
  opening: Opening | null;
}

function ExplorerFigure(props: ExplorerFigureProps) {
  const { explorer, view, cue, name, spot, active, tagged, opening } = props;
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
  const [dx, dz] = footing(spot, room, explorer.side);
  const level = wading ? WADE : groundAt(room, [dx, dz]);
  const target = [x + dx, taken ? -3 : level, z + dz] as const;
  const start = useRef<[number, number, number]>(
    opening ? [x + dx * THROWN, target[1], z + dz * THROWN] : [...target],
  );
  /** Out cold at the bottom of the shaft, until they get up. */
  const [out, setOut] = useState(opening !== null);
  useEffect(() => {
    if (!out) return;
    heading.current = seat * 2.1;
    body.current?.rotation.set(0, heading.current, 0);
    performer.hold('Fall');
    if (opening === 'landing') return;
    const wait = opening === 'waking' ? FIRST_UP + seat * NEXT_UP : 0;
    const timer = setTimeout(() => {
      performer.act('Rise');
      setOut(false);
    }, wait);
    return () => clearTimeout(timer);
  }, [performer, out, opening, seat]);

  const gesture = cue && gestureOf(cue.event, view);
  const move = gesture?.seat === seat ? gesture.move : null;
  const towards = move && gesture ? headingTo(pos, gesture.towards) : null;
  const beat = cue?.id;
  useEffect(() => {
    if (!move) return;
    performer.act(move);
    if (towards !== null) heading.current = towards;
  }, [performer, move, towards, beat]);

  const before = useRef(status);
  useLayoutEffect(() => {
    // Nobody saw the way they swam: they come up where they chose to.
    if (before.current === 'diving' && status !== 'diving')
      figure.current?.position.set(x + dx, target[1], z + dz);
  });
  // Somebody who was already down when the page opened does not fall again.
  useEffect(() => {
    if (before.current === 'standing' && status === 'down') performer.act('Fall');
    if (before.current === 'down' && status === 'standing') performer.act('Rise');
    before.current = status;
  }, [performer, status]);

  const lit = status === 'standing' && !hidden && !out;
  useEffect(() => {
    for (const material of glow) material.emissiveIntensity = lit ? 2.4 : 0.04;
  }, [glow, lit]);

  useFrame(({ clock }, delta) => {
    if (!figure.current || !body.current) return;
    if (out) {
      performer.update(delta);
      return;
    }
    const { position } = figure.current;
    const upright = status === 'standing';
    // Nobody walks before they are on their feet.
    const rising = performer.playing === 'Rise' && performer.acting;
    const way = travel(position, target, view.tiles, rising ? 0 : PACE, rising ? 0 : delta);
    const moving = !rising && way.left > 0.02 && upright;
    const grade = moving ? way.grade : 0;
    if (!rising && way.left > 0.05) heading.current = way.heading;
    const ground = way.room?.feature === 'basin' ? WADE : way.ground;
    if (taken) position.y = MathUtils.damp(position.y, target[1], 1.6, delta);
    else position.y = MathUtils.damp(position.y, ground, grade ? 30 : 8, delta);
    figure.current.visible = position.y > -2;

    // Down a slope one slips, rope or not. A wall is climbed both ways, facing it.
    const climbing = grade > 0 || (grade < 0 && way.room?.feature === 'ledge');
    const steep = Math.atan(Math.abs(grade));
    const aside = moving ? way.aside : 0;
    const rest = climbing
      ? 'Climb'
      : grade < 0
        ? 'Slip'
        : aside
          ? 'Sidle'
          : restOf(explorer, view, moving);
    performer.rest(rest, {
      speed: rest === 'Run' ? CADENCE : aside ? aside * SHUFFLE : climbing ? Math.sign(grade) : 1,
      urgent: moving || taken,
      fade: upright ? undefined : 0.3,
    });
    performer.update(delta);
    // Under water there is only a ring on the surface, and a name.
    body.current.visible = status !== 'diving' || performer.acting;
    const acting = moving || performer.playing !== rest;
    const waiting = room?.feature === 'squeeze' ? outOf(room) : wrapped(heading.current) * AWAY;
    let facing = acting ? heading.current : waiting;
    if (climbing && grade < 0) facing += Math.PI;
    if (aside) facing -= (aside * Math.PI) / 2;
    const { rotation, position: held } = body.current;
    rotation.y = turn(rotation.y, facing, 10, delta);
    // Upright against a wall, flat along a slope, and clear of the rock.
    rotation.x = MathUtils.damp(rotation.x, climbing ? Math.PI / 2 - steep : steep, 12, delta);
    const away = climbing ? -Math.sin(steep) * HANG : 0;
    const above = climbing ? Math.cos(steep) * HANG : 0;
    glide(held, [Math.sin(facing) * away, above, Math.cos(facing) * away], 12, delta);
    if (halo.current) halo.current.visible = !grade;
    halo.current?.scale.setScalar(active ? 1.15 + Math.sin(clock.elapsedTime * 4) * 0.12 : 1);
  });

  return (
    <group ref={figure} position={start.current}>
      <mesh ref={halo} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.21, active ? 0.28 : 0.24, 28]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.95 : 0.5} />
      </mesh>
      <group ref={body} scale={FIGURE} rotation-order="YXZ">
        <primitive object={model} />
      </group>
      {tagged && !taken && !opening && (
        <NameTag name={name} color={status === 'down' ? '#ff7a70' : '#f1efe6'} />
      )}
    </group>
  );
}

interface ExplorersProps {
  view: GameView;
  cue: Cue | null;
  opening?: Opening | null;
}

export function Explorers({ view, cue, opening = null }: ExplorersProps) {
  const nameOf = useExplorerName(view);
  return view.explorers.map((explorer) => {
    const together = view.explorers.filter(
      (other) => sameCell(other.pos, explorer.pos) && other.status !== 'taken',
    );
    const active = explorer.seat === activeSeat(view);
    const hunted = view.prowlers.some(({ pos }) => sameCell(pos, explorer.pos));
    const place = Math.max(together.indexOf(explorer), 0);
    const spot =
      tileAt(view.tiles, explorer.pos)?.feature === 'squeeze'
        ? inFile(place, together.length)
        : standingSpot(place, together.length, hunted);
    return (
      <ExplorerFigure
        key={explorer.seat}
        explorer={explorer}
        view={view}
        cue={cue}
        name={nameOf(explorer.seat)}
        spot={spot}
        active={active}
        tagged={active || together.length === 1}
        opening={opening}
      />
    );
  });
}
