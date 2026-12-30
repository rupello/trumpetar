import type { Axis } from '../control/axis';
import { fitAxis } from '../control/axis';
import type { Calibration } from '../control/controller';
import { assignHands, MOUTH_VERSION } from '../control/controller';
import { fitMouth } from '../control/mouth';
import { fingerFeatures, VALVE_FINGERS } from '../tracking/geometry';
import type { Frame } from '../tracking/types';

const PREPARE_MS = 1500;
const RECORD_MS = 1500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type Listen = (listener: (frame: Frame) => void) => () => void;

/** Walks the player through holding poses, then learns their personal ranges. */
export async function calibrate(part: 'valves' | 'mouth', current: Calibration, listen: Listen,
  prompt: (text: string) => void): Promise<Calibration> {
  const record = async (text: string) => {
    prompt(`${text}…`);
    await wait(PREPARE_MS);
    prompt(`${text} — hold it`);
    const frames: Frame[] = [];
    const stop = listen((frame) => frames.push(frame));
    await wait(RECORD_MS);
    stop();
    return frames;
  };
  const need = (axis: Axis | null, what: string): Axis => {
    if (!axis) throw new Error(`Couldn't tell ${what} apart. Make the poses more different, check the light, and try again.`);
    return axis;
  };

  if (part === 'valves') {
    const up = await record('Right hand: fingers up, relaxed');
    const down = await record('Right hand: press all three valves, only as far as is comfortable');
    const features = (frames: Frame[], mcp: number) => frames.flatMap((f) => {
      const hand = f.kind === 'hand' ? assignHands(f.hands).right : undefined;
      return hand ? [fingerFeatures(hand.world, mcp)] : [];
    });
    const valves = VALVE_FINGERS.map((mcp, i) =>
      need(fitAxis(features(up, mcp), features(down, mcp)), `valve ${i + 1} up and down`));
    return { ...current, valves: valves as [Axis, Axis, Axis] };
  }

  const mouth = (frames: Frame[]) =>
    frames.flatMap((f) => (f.kind === 'face' && f.mouth ? [f.mouth.features] : []));
  const rest = mouth(await record('Relax, lips closed'));
  const low = mouth(await record('Lowest note: blow through pursed lips, like “oo”'));
  const high = mouth(await record('Highest note: blow through a wide smile, lips just apart'));
  const { blow, register } = fitMouth(rest, low, high);
  return {
    ...current,
    blow: need(blow, 'resting and blowing'),
    register: need(register, 'low and high notes'),
    mouthVersion: MOUTH_VERSION,
  };
}

const KEY = 'trumpetar.calibration.v1';

export function loadCalibration(fallback: Calibration): Calibration {
  try {
    const saved: Partial<Calibration> | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved?.valves) return fallback;
    // Never keep saved copies of the built-in mouth guesses: those can improve.
    return saved.mouthVersion === MOUTH_VERSION ? { ...fallback, ...saved } : { ...fallback, valves: saved.valves };
  } catch {
    return fallback;
  }
}

export const saveCalibration = (c: Calibration) => localStorage.setItem(KEY, JSON.stringify(c));
