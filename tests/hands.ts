import type { Vec3 } from '../src/tracking/geometry';
import type { HandFrame, TrackedHand } from '../src/tracking/types';

/** Builds a plausible hand whose fingers bend toward the camera by `curl` 0–1. */
function points(curl: number[], x: number, y: number, pinched: boolean): Vec3[] {
  const S = 0.1;
  const out: Vec3[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));
  for (let f = 0; f < 4; f++) {
    let p = { x: x + (f - 1) * 0.025, y: y - S, z: 0 };
    out[5 + f * 4] = p;
    let bend = 0.15;
    for (let j = 1; j < 4; j++) {
      bend += 0.1 + curl[f] * 0.65;
      p = { x: p.x, y: p.y - Math.cos(bend) * 0.035, z: p.z - Math.sin(bend) * 0.035 };
      out[5 + f * 4 + j] = p;
    }
  }
  out[4] = pinched ? { ...out[8], x: out[8].x + 0.01 } : { ...out[8], x: out[8].x + 0.12 };
  return out;
}

export interface Pose { valves?: number[]; height?: number; pinched?: boolean }

export function frame(t: number, { valves = [0, 0, 0], height = 0.25, pinched = false }: Pose): HandFrame {
  const hand = (side: 'Left' | 'Right', p: Vec3[]): TrackedHand => ({ side, image: p, world: p });
  // The palm centre sits two thirds of a palm (0.1) above the wrist.
  return {
    kind: 'hand', t, aspect: 1,
    hands: [
      hand('Right', points([...valves, 0], 0.25, 0.6, false)),
      hand('Left', points([0, 0, 0, 0], 0.75, 1 - height + 0.0667, pinched)),
    ],
  };
}

/** Moves linearly from pose to pose at 30 fps, holding each one. */
export function perform(steps: { pose: Required<Pose>; move: number; hold: number }[]): HandFrame[] {
  const frames: HandFrame[] = [];
  let from = steps[0].pose;
  for (const { pose, move, hold } of steps) {
    for (let i = 1; i <= move + hold; i++) {
      const k = Math.min(1, i / Math.max(1, move));
      const mix = (a: number, b: number) => a + (b - a) * k;
      frames.push(frame(1000 + (frames.length * 1000) / 30, {
        valves: pose.valves.map((b, j) => mix(from.valves[j], b)),
        height: mix(from.height, pose.height),
        pinched: pose.pinched,
      }));
    }
    from = pose;
  }
  return frames;
}
