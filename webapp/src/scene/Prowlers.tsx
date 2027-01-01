import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { sameCell, tileAt } from '../game/grid';
import type { Cue } from '../game/store';
import type { GameView } from '../protocol/GameView';
import type { Prowler } from '../protocol/Prowler';
import { prowlerMoveOf } from './gestures';
import { footing, prowlerSpot, toWorld } from './layout';
import { preloadModel, useDressedActor } from './model';
import skin from './models/prowler-skin.webp';
import stilts from './models/prowler.glb?url';
import { flatDistance, turn, walk } from './motion';

preloadModel(stilts);

const FIGURE = 0.88;
const PACE = 2.7;
const CADENCE = 1.9;

interface ProwlerFigureProps {
  prowler: Prowler;
  view: GameView;
  cue: Cue | null;
  spot: [number, number];
  /** An explorer is in the room: it faces them, and the player with them. */
  hunting: boolean;
}

function ProwlerFigure({ prowler, view, cue, spot, hunting }: ProwlerFigureProps) {
  const { model, glow, performer } = useDressedActor(stilts, 'prowler', skin);
  const figure = useRef<Group>(null);
  const heading = useRef(0);
  const { pos, dazed } = prowler;
  const [x, , z] = toWorld(pos);
  const [dx, dz] = footing(spot, tileAt(view.tiles, pos));
  const target = [x + dx, 0, z + dz] as const;
  const start = useRef([...target] as [number, number, number]);

  const move = cue && prowlerMoveOf(cue.event, prowler, view.explorers);
  const beat = cue?.id;
  useEffect(() => {
    if (move) performer.act(move);
  }, [performer, move, beat]);

  useEffect(() => {
    for (const material of glow) {
      material.emissive.set(dazed ? '#6f93a8' : '#ff7a52');
      material.emissiveIntensity = dazed ? 0.5 : 3;
    }
  }, [glow, dazed]);

  useFrame((_, delta) => {
    if (!figure.current) return;
    const { position, rotation } = figure.current;
    if (flatDistance(position, target) > 0.05)
      heading.current = Math.atan2(target[0] - position.x, target[2] - position.z);
    const moving = walk(position, target, PACE, delta) > 0.02;
    if (!moving && hunting) heading.current = 0;
    rotation.y = turn(rotation.y, heading.current, 7, delta);
    performer.rest(moving ? 'Walk' : dazed ? 'Dazed' : 'Idle', {
      speed: moving ? CADENCE : 1,
      urgent: moving,
    });
    performer.update(delta);
  });

  return (
    <group ref={figure} position={start.current} scale={FIGURE}>
      <primitive object={model} />
    </group>
  );
}

export function Prowlers({ view, cue }: { view: GameView; cue: Cue | null }) {
  const { prowlers } = view;
  const [seen, setSeen] = useState(prowlers);
  const event = cue?.event;
  // It is no longer in the view while it digs itself back in: it stays on stage until that is over.
  const leaving =
    event?.type === 'prowlerLeft' ? seen.find(({ id }) => id === event.id) : undefined;
  if (!leaving && seen !== prowlers) setSeen(prowlers);
  const onStage = leaving ? [...prowlers, leaving] : prowlers;
  return onStage.map((prowler) => {
    const pack = onStage.filter(({ pos }) => sameCell(pos, prowler.pos));
    const hunting = view.explorers.some(
      ({ pos, status }) => status !== 'taken' && sameCell(pos, prowler.pos),
    );
    return (
      <ProwlerFigure
        key={prowler.id}
        prowler={prowler}
        view={view}
        cue={cue}
        spot={prowlerSpot(pack.indexOf(prowler), pack.length, hunting)}
        hunting={hunting}
      />
    );
  });
}
