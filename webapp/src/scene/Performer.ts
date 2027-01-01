import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  type Object3D,
} from 'three';

const FADE = 0.18;

/**
 * Plays the animations of one model: a rest, which goes on for as long as nothing else happens, and
 * gestures played once over it. A gesture gives way to whatever moves the model.
 */
export class Performer {
  private readonly mixer: AnimationMixer;
  private readonly actions: Map<string, AnimationAction>;
  private current: AnimationAction | null = null;
  private gesture: AnimationAction | null = null;

  /** `still` holds every rest on its first pose and skips the gestures, for reduced motion. */
  constructor(
    model: Object3D,
    clips: AnimationClip[],
    private readonly still = false,
  ) {
    this.mixer = new AnimationMixer(model);
    this.actions = new Map(clips.map((clip) => [clip.name, this.mixer.clipAction(clip)]));
  }

  /** The name of what is being played. */
  get playing() {
    return this.current?.getClip().name ?? null;
  }

  /** True until the gesture is over. */
  get acting() {
    return this.gesture?.isRunning() ?? false;
  }

  rest(name: string, { speed = 1, urgent = false, fade = FADE } = {}) {
    if (this.acting && !urgent) return;
    this.gesture = null;
    const action = this.fadeTo(name, fade);
    action.setLoop(LoopRepeat, Infinity);
    action.timeScale = this.still ? 0 : speed;
  }

  /** Goes straight to the end of a gesture, for what had already happened. */
  hold(name: string) {
    const action = this.fadeTo(name, 0);
    action.time = action.getClip().duration;
    action.timeScale = 0;
    this.gesture = null;
  }

  act(name: string, { from }: { from?: number } = {}) {
    if (this.still) return;
    const action = this.fadeTo(name, FADE);
    if (from !== undefined) action.reset().time = from;
    action.setLoop(LoopOnce, 1);
    // It holds its last pose until the rest has taken over, rather than snapping back.
    action.clampWhenFinished = true;
    action.timeScale = 1;
    this.gesture = action;
  }

  update(delta: number) {
    this.mixer.update(delta);
  }

  /** Lets go of everything. It can start again: React mounts twice while developing. */
  dispose() {
    this.mixer.stopAllAction();
    this.current = null;
    this.gesture = null;
  }

  private fadeTo(name: string, seconds: number) {
    const action = this.actions.get(name);
    if (!action) throw new Error(`The model has no animation called ${name}`);
    if (action === this.current) return action;
    action.reset().setEffectiveWeight(1).play();
    if (this.current) action.crossFadeFrom(this.current, seconds, false);
    this.current = action;
    return action;
  }
}
