import { AnimationClip, NumberKeyframeTrack, Object3D } from 'three';
import { Performer } from './Performer';

const clip = (name: string, seconds = 1) =>
  new AnimationClip(name, seconds, [
    new NumberKeyframeTrack('.position[x]', [0, seconds], [0, seconds]),
  ]);

const perform = (still = false) =>
  new Performer(new Object3D(), [clip('Idle'), clip('Run'), clip('Work', 2)], still);

it('goes back to rest once a gesture is over', () => {
  const performer = perform();
  performer.rest('Idle');
  performer.act('Work');
  performer.update(1);
  performer.rest('Idle');
  expect(performer.playing).toBe('Work');
  performer.update(1.1);
  performer.rest('Idle');
  expect(performer.playing).toBe('Idle');
});

it('drops a gesture when it has to move', () => {
  const performer = perform();
  performer.act('Work');
  performer.rest('Run', { urgent: true });
  expect(performer.playing).toBe('Run');
});

it('skips the gestures and holds its pose under reduced motion', () => {
  const model = new Object3D();
  const performer = new Performer(model, [clip('Idle'), clip('Work')], true);
  performer.rest('Idle');
  performer.act('Work');
  performer.update(0.5);
  expect(performer.playing).toBe('Idle');
  expect(model.position.x).toBe(0);
});

it('plays again after it was let go', () => {
  const model = new Object3D();
  const performer = new Performer(model, [clip('Idle')]);
  performer.rest('Idle');
  performer.dispose();
  performer.rest('Idle');
  performer.update(0.5);
  expect(model.position.x).toBeCloseTo(0.5);
});

it('names the animation a model lacks', () => {
  expect(() => perform().rest('Dance')).toThrow('Dance');
});

it('can start from the end of a gesture, under reduced motion too', () => {
  const model = new Object3D();
  const performer = new Performer(model, [clip('Fall', 2)], true);
  performer.hold('Fall');
  performer.update(0.5);
  expect(model.position.x).toBe(2);
});
