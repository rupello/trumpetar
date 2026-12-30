/** A direction in feature space, scaled so pose A reads 0 and pose B reads 1. */
export interface Axis { weights: number[]; zero: number; span: number }

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

export const project = (axis: Axis, features: number[]) =>
  (dot(axis.weights, features) - axis.zero) / axis.span;

function stats(samples: number[][]) {
  const n = samples.length;
  const mean = samples[0].map((_, i) => samples.reduce((s, x) => s + x[i], 0) / n);
  const variance = mean.map((m, i) => samples.reduce((s, x) => s + (x[i] - m) ** 2, 0) / n);
  return { mean, variance };
}

/**
 * Learns the axis separating two recorded poses (a diagonal Fisher
 * discriminant): features that differ a lot and jitter little count the most.
 * Returns null if there are too few samples or the poses look alike.
 */
export function fitAxis(a: number[][], b: number[][], minSeparation = 0.08): Axis | null {
  if (a.length < 5 || b.length < 5) return null;
  const A = stats(a);
  const B = stats(b);
  const diff = B.mean.map((m, i) => m - A.mean[i]);
  const spread = diff.map((_, i) => A.variance[i] + B.variance[i] + 0.0025);
  if (Math.max(...diff.map(Math.abs)) < minSeparation) return null;
  const weights = diff.map((d, i) => d / spread[i]);
  const span = dot(weights, diff);
  // Poses overlap if their gap is under about two standard deviations.
  const sd = Math.sqrt(weights.reduce((s, w, i) => s + w * w * (A.variance[i] + B.variance[i]), 0));
  if (span < 2 * sd) return null;
  return { weights, zero: dot(weights, A.mean), span };
}
