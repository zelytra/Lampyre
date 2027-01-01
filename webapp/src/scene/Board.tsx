import { CameraControls, Sparkles } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, Vignette } from '@react-three/postprocessing';
import { type ReactNode, Suspense, useEffect, useRef } from 'react';
import type { Fog, Group } from 'three';
import { placeOfEvent } from '../game/places';
import type { Opening } from '../features/play/useOpening';
import type { RoomChoice } from '../features/play/useRoomChoice';
import { activeExplorer } from '../game/selectors';
import { type Cue, prefersReducedMotion } from '../game/store';
import type { Action } from '../protocol/Action';
import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import type { Cell } from '../protocol/Cell';
import { Descent } from './Descent';
import { Effects } from './Effects';
import { Explorers } from './Explorers';
import { toWorld } from './layout';
import { Lights } from './Lights';
import { Marks } from './Marks';
import { forgetModels } from './model';
import { GLOW } from './palette';
import { Prowlers } from './Prowlers';
import { Retry } from './Retry';
import { BareRooms, PendingRoom, Rooms } from './Rooms';

const DARK = '#0a1f2e';
const CAMERA_OFFSET = [0, 8.2, 7.4] as const;
/** Below this width for one unit of height, the camera steps back to keep the sides in view. */
const COMFORTABLE_ASPECT = 1.15;
/** Beside whoever lies at the bottom of the shaft, and how long it stays there. */
const CLOSE = [1.3, 2.3, 2.9] as const;
const STAY = 1600;

interface CameraProps {
  focus: Cell;
  recenter: number;
  opening: Opening | null;
}

/** Follows the action without ever taking the angle or the zoom away from the player. */
function Camera({ focus, recenter, opening }: CameraProps) {
  const controls = useRef<CameraControls>(null);
  const aspect = useThree(({ size }) => size.width / size.height);
  const stepBack = Math.min(Math.max(1, COMFORTABLE_ASPECT / aspect), 1.9);
  const { x: column, y: row } = focus;
  const focusRef = useRef(focus);
  useEffect(() => {
    const [x, , z] = toWorld({ x: column, y: row });
    void controls.current?.moveTo(x, 0, z, true);
  }, [column, row]);
  useEffect(() => {
    const [x, , z] = toWorld({ x: column, y: row });
    const [dx, dy, dz] = CAMERA_OFFSET.map((offset) => offset * stepBack);
    void controls.current?.setLookAt(x + dx, dy, z + dz, x, 0, z, recenter > 0);
    // On request or when the frame changes shape: the effect above handles the moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenter, stepBack]);
  const close = useRef(false);
  useEffect(() => {
    const { x: atX, y: atY } = focusRef.current;
    const [x, , z] = toWorld({ x: atX, y: atY });
    const look = (from: readonly number[], smooth: boolean) => {
      const [dx, dy, dz] = from.map((offset) => offset * stepBack);
      void controls.current?.setLookAt(x + dx, dy, z + dz, x, 0, z, smooth);
    };
    if (opening === 'landing') {
      close.current = true;
      look(CLOSE, false);
    }
    if (opening === 'landing' || !close.current) return;
    const stepAway = () => {
      close.current = false;
      look(CAMERA_OFFSET, true);
    };
    // Skipped, it steps away at once.
    const timer = setTimeout(stepAway, opening ? STAY : 0);
    return () => clearTimeout(timer);
  }, [opening, stepBack]);
  return (
    <CameraControls
      ref={controls}
      minDistance={4}
      maxDistance={38}
      minPolarAngle={0.1}
      maxPolarAngle={1.2}
      smoothTime={0.35}
    />
  );
}

/** Hides the far rooms, but steps back with the camera: from high up, the whole cave shows. */
function Haze() {
  const fog = useRef<Fog>(null);
  useFrame(({ camera }) => {
    if (!fog.current) return;
    fog.current.near = 8 + camera.position.y;
    fog.current.far = 34 + camera.position.y * 1.6;
  });
  return <fog ref={fog} attach="fog" args={[DARK, 16, 48]} />;
}

/** Shakes what it holds for a moment each time `trigger` changes to something. */
function Quake({ trigger, children }: { trigger: number | null; children: ReactNode }) {
  const group = useRef<Group>(null);
  const strength = useRef(0);
  useEffect(() => {
    if (trigger !== null && !prefersReducedMotion()) strength.current = 1;
  }, [trigger]);
  useFrame(({ clock }, delta) => {
    strength.current = Math.max(strength.current - delta * 1.3, 0);
    const swing = strength.current ** 2 * 0.13;
    const time = clock.elapsedTime * 45;
    group.current?.position.set(Math.sin(time) * swing, 0, Math.cos(time * 1.3) * swing);
  });
  return <group ref={group}>{children}</group>;
}

const shakes = (event: Event) =>
  ['rumbled', 'collapsed', 'blasted'].includes(event.type) ||
  (event.type === 'echoDrawn' && event.card.echo === 'tremor');

export interface BoardProps {
  view: GameView;
  cue: Cue | null;
  playable: boolean;
  choice: RoomChoice;
  asked: Cell | null;
  recenter: number;
  onAct: (action: Action) => void;
  onAsk: (at: Cell) => void;
  onTurnRoom?: () => void;
  opening: Opening | null;
  onOpening: (next: Opening) => void;
}

/** Says when the board is there to be seen: its first pictures take a while. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 4) onReady();
  });
  return null;
}

export function Board(props: BoardProps) {
  const { view, cue, playable, choice, asked, recenter, onAct, onAsk, onTurnRoom } = props;
  const { opening, onOpening } = props;
  const focus = (cue && placeOfEvent(cue.event, view)) ??
    activeExplorer(view)?.pos ?? { x: 0, y: 0 };
  const quakes = opening === 'waking' ? 0 : cue && shakes(cue.event) ? cue.id : null;
  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ fov: 42, position: [...CAMERA_OFFSET] }}>
      <color attach="background" args={[DARK]} />
      {opening === 'falling' ? (
        <>
          <fog attach="fog" args={[DARK, 5, 13]} />
          <Retry onRetry={forgetModels}>
            <Suspense fallback={null}>
              <Descent explorers={view.explorers} onLanded={() => onOpening('landing')} />
            </Suspense>
          </Retry>
        </>
      ) : (
        <>
          <Haze />
          <Camera focus={focus} recenter={recenter} opening={opening} />
          <Lights view={view} />
          <Quake trigger={quakes}>
            {/* The board does not wait for the models. */}
            <Retry onRetry={forgetModels}>
              <Suspense fallback={<BareRooms tiles={view.tiles} />}>
                <Rooms tiles={view.tiles} spores={view.spores} />
                {view.pending && choice.at && (
                  <PendingRoom
                    pending={view.pending}
                    offer={choice.offer}
                    at={choice.at}
                    turns={choice.turns}
                    onTurn={onTurnRoom}
                  />
                )}
              </Suspense>
              <Suspense fallback={null}>
                <Explorers view={view} cue={cue} opening={opening} />
                {opening === 'landing' && <Ready onReady={() => onOpening('waking')} />}
                <Prowlers view={view} cue={cue} />
              </Suspense>
            </Retry>
            <Marks
              view={view}
              playable={playable}
              choice={choice}
              asked={asked}
              onAct={onAct}
              onAsk={onAsk}
            />
            <Effects cue={cue} view={view} />
          </Quake>
          <Sparkles
            count={36}
            scale={[26, 5, 26]}
            position={[0, 2, 0]}
            size={1.8}
            speed={0.25}
            opacity={0.45}
            color={GLOW.motes}
          />
        </>
      )}
      <EffectComposer>
        <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.85} />
        <BrightnessContrast brightness={-0.02} contrast={0.16} />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
