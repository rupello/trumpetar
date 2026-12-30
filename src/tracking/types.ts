import type { Vec3 } from './geometry';

export type TaskKind = 'hand' | 'face';

export interface TrackedHand {
  side: 'Left' | 'Right';
  image: Vec3[];
  world: Vec3[];
}

/** `t` is the capture time in ms on the performance.now() clock. */
export interface HandFrame { kind: 'hand'; t: number; aspect: number; hands: TrackedHand[] }

export interface FaceFrame {
  kind: 'face';
  t: number;
  aspect: number;
  /** null when no face is visible. */
  mouth: { features: number[]; outline: Vec3[] } | null;
}

export type Frame = HandFrame | FaceFrame;
