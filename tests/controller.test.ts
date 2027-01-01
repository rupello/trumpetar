import { describe, expect, test } from 'vitest';
import type { Pose } from './hands';
import { frame, perform } from './hands';
import { fitAxis, project } from '../src/control/axis';
import { assignHands, Controller, DEFAULT_CALIBRATION } from '../src/control/controller';
import { Hysteresis, Settler, ZoneSelector } from '../src/control/filters';
import { fitMouth } from '../src/control/mouth';
import type { Session } from '../src/control/session';
import { replay } from '../src/control/session';
import { tipDrop } from '../src/tracking/geometry';
import type { FaceFrame, HandFrame } from '../src/tracking/types';

const OPEN: Required<Pose> = { valves: [0, 0, 0], height: 0.25, pinched: true };
const session = (frames: Session['frames']): Session => ({ source: 'hand', calibration: DEFAULT_CALIBRATION, frames });
const midis = (frames: HandFrame[]) => replay(session(frames)).map((n) => n.midi);

test('tipDrop ignores where the hand is, its size and its tilt', () => {
  const { image } = frame(0, { valves: [0.5, 0, 0] }).hands[0];
  const drop = tipDrop(image, 1, 5);
  const turned = image.map(({ x, y, z }) => ({ x: 0.3 + 2 * (x * 0.8 - y * 0.6), y: 2 * (x * 0.6 + y * 0.8), z }));
  expect(tipDrop(turned, 1, 5)).toBeCloseTo(drop);
  expect(drop).toBeGreaterThan(tipDrop(image, 1, 9) + 0.2);
});

test('swapping valve 2 for 1+3 slurs straight there, with no notes between', () => {
  const frames = perform([
    { pose: { ...OPEN, valves: [0, 1, 0] }, move: 0, hold: 15 },
    { pose: { ...OPEN, valves: [1, 0, 1] }, move: 3, hold: 15 },
  ]);
  expect(midis(frames)).toEqual([59, 55]);
});

test('valves landing one frame apart still make one note', () => {
  const frames = perform([
    { pose: OPEN, move: 0, hold: 10 },
    { pose: { ...OPEN, valves: [1, 0.35, 0] }, move: 2, hold: 0 },
    { pose: { ...OPEN, valves: [1, 1, 0] }, move: 1, hold: 10 },
  ]);
  expect(midis(frames)).toEqual([60, 57]);
});

test('a single valve sounds on the first frame that reaches the bottom', () => {
  const frames = perform([
    { pose: OPEN, move: 0, hold: 10 },
    { pose: { ...OPEN, valves: [0, 1, 0] }, move: 2, hold: 10 },
  ]);
  const notes = replay(session(frames));
  expect(notes.map((n) => n.midi)).toEqual([60, 59]);
  expect(notes[1].t).toBeLessThanOrEqual(frames[11].t);
});

test('a jittery half-pressed finger does not retrigger', () => {
  const frames = Array.from({ length: 90 }, (_, i) =>
    frame(1000 + i * 33, { ...OPEN, valves: [0.5 + 0.08 * Math.sin(i * 2.1), 0, 0] }));
  expect(midis(frames).length).toBeLessThanOrEqual(2);
});

describe('valves follow fingertip jumps, not position', () => {
  const player = (start = 0) => {
    const c = new Controller();
    let t = 1000;
    let curl = start;
    return (to: number, frames: number, hold = 10) => {
      const from = curl;
      const seen: boolean[] = [];
      for (let i = 1; i <= frames + hold; i++) {
        curl = from + (to - from) * Math.min(1, i / frames);
        seen.push(c.update(frame((t += 33), { valves: [curl, 0, 0] })).valves[0]);
      }
      return seen;
    };
  };

  test('a curved resting finger is up, and presses and releases from there', () => {
    const move = player(0.4);
    for (let i = 0; i < 3; i++) {
      expect(move(0.4, 3).at(-1)).toBe(false);
      expect(move(0.85, 3).at(-1)).toBe(true);
    }
    // Back to the curved rest, without straightening.
    expect(move(0.4, 3).at(-1)).toBe(false);
  });

  test('a slowly drooping finger does not press; a full press always does', () => {
    const move = player();
    expect(move(0.5, 90).includes(true)).toBe(false);
    expect(move(1, 90).at(-1)).toBe(true);
  });

  test('a long hold stays down', () => {
    const move = player();
    move(0.9, 3);
    expect(move(0.7, 90, 150).includes(false)).toBe(false);
  });
});

test('a quick sweep up skips most of the registers between', () => {
  const frames = perform([
    { pose: OPEN, move: 0, hold: 10 },
    { pose: { ...OPEN, height: 0.75 }, move: 5, hold: 20 },
  ]);
  const notes = midis(frames);
  expect(notes[0]).toBe(60);
  expect(notes.at(-1)).toBe(84);
  expect(notes.length).toBeLessThanOrEqual(3);
});

test('losing the blowing hand stops the note; a brief dropout does not', () => {
  const c = new Controller();
  c.update(frame(1000, OPEN));
  expect(c.state.blowing).toBe(true);
  const none = (t: number): HandFrame => ({ kind: 'hand', t, aspect: 1, hands: [] });
  expect(c.update(none(1100)).blowing).toBe(true);
  expect(c.update(none(1300)).blowing).toBe(false);
});

test('two hands given the same label are told apart by position', () => {
  const [a, b] = frame(0, {}).hands;
  const { left, right } = assignHands([{ ...b, side: 'Right' }, a]);
  expect(right).toBe(a);
  expect(left?.image).toBe(b.image);
});

describe('mouth mode', () => {
  const pose = (width: number, gap: number) => Array.from({ length: 30 }, (_, i) =>
    [width + 0.008 * Math.sin(i * 2), gap + 0.004 * Math.sin(i * 3)]);
  const rest = pose(0.54, 0.012);
  const low = pose(0.39, 0.06);
  const high = pose(0.77, 0.09);
  const player = () => {
    const { blow, register } = fitMouth(rest, low, high);
    const c = new Controller({ ...DEFAULT_CALIBRATION, blow: blow!, register: register! }, 'mouth');
    let t = 1000;
    return (features: number[][]) => features.map((f) => {
      const frame: FaceFrame = { kind: 'face', t: (t += 33), aspect: 1, mouth: { features: f, outline: [] } };
      return c.update(frame);
    });
  };

  test('parted lips blow, closed lips stop, whatever the width', () => {
    const hold = player();
    for (const width of [0.39, 0.54, 0.77]) {
      expect(hold(pose(width, 0.012)).at(-1)!.blowing).toBe(false);
      expect(hold(pose(width, 0.06)).at(-1)!.blowing).toBe(true);
    }
  });

  test('a slow glide sounds every register in order without a break', () => {
    const hold = player();
    hold(low);
    const glide = hold(Array.from({ length: 90 }, (_, i) => [0.39 + (0.38 * i) / 89, 0.06]));
    expect(glide.every((s) => s.blowing)).toBe(true);
    expect([...new Set(glide.map((s) => s.partial))]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('the ends can be reached without straining', () => {
    const hold = player();
    expect(hold(pose(0.74, 0.06)).at(-1)!.partial).toBe(5);
    expect(hold(pose(0.42, 0.06)).at(-1)!.partial).toBe(0);
  });

  test('refuses poses it cannot tell apart', () => {
    expect(fitMouth(rest, rest, high).blow).toBeNull();
    expect(fitMouth(rest, low, low).register).toBeNull();
  });
});

test('fitAxis scales the poses to 0 and 1, and rejects ones that look alike', () => {
  const near = (x: number) => Array.from({ length: 20 }, (_, i) => [x + 0.02 * Math.sin(i), Math.sin(i * 7)]);
  const axis = fitAxis(near(0.2), near(0.9))!;
  expect(project(axis, [0.2, 0])).toBeCloseTo(0, 0);
  expect(project(axis, [0.9, 0])).toBeCloseTo(1, 0);
  expect(fitAxis(near(0.5), near(0.52))).toBeNull();
  expect(fitAxis([], near(1))).toBeNull();
});

test('filters', () => {
  const h = new Hysteresis(0.6, 0.4);
  expect([0.5, 0.6, 0.5, 0.4, 0.5].map((x) => h.update(x))).toEqual([false, true, true, false, false]);
  const z = new ZoneSelector(6);
  expect([0.1, 0.19, 0.25, 0.16, 0.05].map((x) => z.update(x))).toEqual([0, 0, 1, 1, 0]);
  const s = new Settler(0, 50);
  expect([s.update(1, true, 0), s.update(1, true, 33), s.update(1, true, 66), s.update(2, false, 70)]).toEqual([0, 0, 1, 2]);
});

const recorded = import.meta.glob<Session>('./sessions/*.json', { eager: true, import: 'default' });
for (const [path, data] of Object.entries(recorded)) {
  test.runIf(data.expected)(`recorded session ${path}`, () => {
    expect(replay(data).map((n) => n.midi)).toEqual(data.expected);
  });
}
