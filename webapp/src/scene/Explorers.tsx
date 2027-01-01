import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { BackSide, type Group, MathUtils } from 'three';
import { useExplorerName } from '../features/play/useExplorerName';
import { sameCell, tileAt } from '../game/grid';
import { activeSeat } from '../game/selectors';
import type { Cue } from '../game/store';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import { PAWN_HEIGHT } from '../shared/profile';
import { ROLE_COLOR } from '../shared/roleColor';
import { useCarried } from './carried';
import { onItsSide, type Spot, standingSpot, TABLE, toWorld } from './layout';
import { NameTag } from './NameTag';
import { INK, MARK, PAINT } from './palette';
import { COVER, PAWN_BACK, PAWN_BODY, PAWN_INK, PAWN_LAMP, RING } from './pieces';

/** The paint is a little lighter than the lamp makes it: pawns are what one looks for. */
const PAINTED = 0.42;
/** A pawn that falls lies on its back, where it stood. */
const LYING = { turn: -Math.PI / 2, high: -PAWN_BACK, near: PAWN_HEIGHT / 2 } as const;
/** How deep a diver stands in the tile: only the shoulders and the head show. */
const UNDER = -0.4;
/** Where they wait before the game, in front of the first tile, and when each of them goes. */
const WAITING = 2.9;
const FIRST = 0.9;
const NEXT = 0.16;

interface PawnProps {
  explorer: Explorer;
  name: string;
  spot: Spot;
  cue: Cue | null;
  active: boolean;
  /** In a crowd the plates would cover each other: only whoever plays keeps theirs. */
  tagged: boolean;
  /** They are about to be put on the board, `total` of them in a row. */
  setting: boolean;
  total: number;
}

function Pawn({ explorer, name, spot, cue, active, tagged, setting, total }: PawnProps) {
  const { role, pos, status, hidden, seat } = explorer;
  const [x, , z] = toWorld(pos);
  const taken = status === 'taken';
  const under = status === 'diving';
  // Whoever is taken leaves the board, over the edge of the table.
  const target = [x + spot[0], taken ? 7 : under ? UNDER : 0, z + spot[1]] as const;
  const aside = (seat - (total - 1) / 2) * 0.62;
  const { piece, start } = useCarried(
    target,
    setting ? [x + aside, TABLE, z + WAITING] : target,
    FIRST + seat * NEXT,
  );
  const body = useRef<Group>(null);
  const shock = useRef(0);
  const hurt = cue?.event.type === 'breathLost' && cue.event.seat === seat ? cue.id : null;
  useEffect(() => {
    if (hurt !== null) shock.current = 1;
  }, [hurt]);

  const down = status === 'down';
  useFrame(({ clock }, delta) => {
    if (!piece.current || !body.current) return;
    piece.current.visible = piece.current.position.y < 6.5;
    shock.current = Math.max(shock.current - delta * 1.5, 0);
    const { position, rotation } = body.current;
    rotation.x = MathUtils.damp(rotation.x, down ? LYING.turn : 0, 9, delta);
    rotation.z = Math.sin(clock.elapsedTime * 24) * shock.current ** 2 * 0.3;
    position.z = MathUtils.damp(position.z, down ? LYING.near : 0, 9, delta);
    position.y = MathUtils.damp(position.y, down ? LYING.high : 0, 9, delta);
  });

  return (
    <group ref={piece} position={start}>
      {active && !under && (
        <mesh geometry={RING} receiveShadow>
          <meshStandardMaterial color={MARK.reach} roughness={0.8} />
        </mesh>
      )}
      <group ref={body}>
        <mesh geometry={PAWN_BODY} castShadow>
          <meshStandardMaterial
            color={ROLE_COLOR[role]}
            emissive={ROLE_COLOR[role]}
            emissiveIntensity={PAINTED}
            roughness={0.42}
          />
        </mesh>
        <mesh geometry={PAWN_INK}>
          <meshBasicMaterial color={INK.line} side={BackSide} />
        </mesh>
        <mesh geometry={PAWN_LAMP}>
          <meshStandardMaterial color={PAINT.lamp} emissive={PAINT.lamp} emissiveIntensity={0.6} />
        </mesh>
      </group>
      {hidden && !down && (
        <>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.42, 0.44, 0.04, 36]} />
            <meshStandardMaterial color={PAINT.shade} roughness={0.9} />
          </mesh>
          <mesh geometry={COVER} castShadow>
            <meshStandardMaterial color={PAINT.shade} transparent opacity={0.55} roughness={0.3} />
          </mesh>
        </>
      )}
      {tagged && !taken && !setting && (
        <NameTag name={name} color={down ? '#ff9a8a' : INK.pale} high={under ? 1.4 : 1.02} />
      )}
    </group>
  );
}

interface ExplorersProps {
  view: GameView;
  cue: Cue | null;
  setting: boolean;
}

export function Explorers({ view, cue, setting }: ExplorersProps) {
  const nameOf = useExplorerName(view);
  return view.explorers.map((explorer) => {
    const { seat, pos, side, status } = explorer;
    const together = view.explorers.filter(
      (other) => sameCell(other.pos, pos) && other.status !== 'taken',
    );
    const active = seat === activeSeat(view);
    const tile = tileAt(view.tiles, pos);
    const crowded =
      view.prowlers.some((prowler) => sameCell(prowler.pos, pos)) ||
      tile?.rubble === true ||
      (view.spores && tile?.feature === 'spores') ||
      // A diver is in the water, the others stand beside it.
      (tile?.flooded === true && status !== 'diving');
    const place = Math.max(together.indexOf(explorer), 0);
    const spot = standingSpot(place, together.length, crowded);
    return (
      <Pawn
        key={seat}
        explorer={explorer}
        name={nameOf(seat)}
        spot={tile ? onItsSide(spot, tile, side) : spot}
        cue={cue}
        active={active}
        tagged={active || together.length === 1}
        setting={setting}
        total={view.explorers.length}
      />
    );
  });
}
