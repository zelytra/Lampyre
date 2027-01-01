import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { sameCell } from '../game/grid';
import type { Cue } from '../game/store';
import type { GameView } from '../protocol/GameView';
import type { Prowler } from '../protocol/Prowler';
import { useCarried } from './carried';
import { prowlerSpot, type Spot, toWorld } from './layout';
import { PAINT } from './palette';
import { EYES, PROWLER_BODY } from './pieces';

/** Where the hand that brings a piece, or takes it away, comes from. */
const HAND = 4.5;

interface PieceProps {
  prowler: Prowler;
  spot: Spot;
  leaving: boolean;
  /** The cue of its last attack. */
  strike: number | null;
}

function Piece({ prowler, spot, leaving, strike }: PieceProps) {
  const [x, , z] = toWorld(prowler.pos);
  const place = [x + spot[0], 0, z + spot[1]] as const;
  const above = [place[0], HAND, place[2]] as const;
  const { piece, start } = useCarried(leaving ? above : place, above);
  const body = useRef<Group>(null);
  const lunge = useRef(0);
  useEffect(() => {
    if (strike !== null) lunge.current = 1;
  }, [strike]);
  useFrame((_, delta) => {
    lunge.current = Math.max(lunge.current - delta * 2.4, 0);
    // It leans on its prey, which stands in front of it.
    const swing = Math.sin(lunge.current * Math.PI);
    body.current?.position.set(0, swing * 0.16, swing * 0.34);
    body.current?.rotation.set(swing * 0.5, 0, 0);
  });
  return (
    <group ref={piece} position={start}>
      <group ref={body}>
        <mesh geometry={PROWLER_BODY} castShadow>
          <meshStandardMaterial color={PAINT.prowler} roughness={0.38} />
        </mesh>
        <mesh geometry={EYES}>
          <meshStandardMaterial color={PAINT.eyes} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

export function Prowlers({ view, cue }: { view: GameView; cue: Cue | null }) {
  const { prowlers } = view;
  const [seen, setSeen] = useState(prowlers);
  const event = cue?.event;
  // It is no longer in the view once it is gone: it stays on stage while it is taken off the board.
  const gone = event?.type === 'prowlerLeft' || event?.type === 'prowlerRepelled';
  const leaving = gone ? seen.find(({ id }) => id === event.id) : undefined;
  if (!leaving && seen !== prowlers) setSeen(prowlers);
  const onStage = leaving ? [...prowlers, leaving] : prowlers;
  const prey =
    event?.type === 'breathLost' && event.cause === 'prowler'
      ? view.explorers.find(({ seat }) => seat === event.seat)
      : undefined;
  return onStage.map((prowler) => {
    const pack = onStage.filter(({ pos }) => sameCell(pos, prowler.pos));
    const hunting = view.explorers.some(
      ({ pos, status }) => status !== 'taken' && sameCell(pos, prowler.pos),
    );
    return (
      <Piece
        key={prowler.id}
        prowler={prowler}
        spot={prowlerSpot(pack.indexOf(prowler), pack.length, hunting)}
        leaving={prowler === leaving}
        strike={cue && prey && sameCell(prey.pos, prowler.pos) ? cue.id : null}
      />
    );
  });
}
