import type { Vec3 } from '../tracking/geometry';
import { distance } from '../tracking/geometry';
import type { Axis } from './axis';
import { fitAxis, project } from './axis';

export const LIP_OUTLINE = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];

/**
 * [mouth width, gap between the lips], in units of eye distance.
 *
 * Width sets the register and the gap means blowing. MediaPipe's expression
 * scores (pucker, smile…) are no use for register: they flip between 0 and 1
 * partway through a smooth movement. And a relaxed mouth is about midway in
 * width between a pucker and a smile, so width can't tell blowing from resting.
 */
export function mouthFeatures(landmarks: Vec3[], aspect: number): number[] {
  const p = (i: number): Vec3 => ({ x: landmarks[i].x * aspect, y: landmarks[i].y, z: landmarks[i].z * aspect });
  const face = distance(p(33), p(263));
  return [distance(p(61), p(291)) / face, distance(p(13), p(14)) / face];
}

/** Learns register and blowing from three recorded poses; null if they look alike. */
export function fitMouth(rest: number[][], low: number[][], high: number[][]): { blow: Axis | null; register: Axis | null } {
  const only = (samples: number[][], keep: number) => samples.map((f) => f.map((v, i) => (i === keep ? v : 0)));
  const register = fitAxis(only(low, 0), only(high, 0));
  const blow = fitAxis(only(rest, 1), only([...low, ...high], 1), 0.015);
  if (!blow) return { blow, register };
  // Scale so the blowing pose with the smaller gap reads 1.
  const mean = (samples: number[][]) => samples.reduce((s, x) => s + project(blow, x), 0) / samples.length;
  const weaker = Math.min(mean(low), mean(high));
  return { blow: weaker < 0.3 ? null : { ...blow, span: blow.span * weaker }, register };
}
