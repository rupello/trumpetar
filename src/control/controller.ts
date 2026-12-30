import type { PlayState, Valves } from '../music/notes';
import { PARTIAL_COUNT } from '../music/notes';
import { fingerFeatures, palmHeight, pinchGap, VALVE_FINGERS } from '../tracking/geometry';
import type { FaceFrame, Frame, HandFrame, TrackedHand } from '../tracking/types';
import type { Axis } from './axis';
import { project } from './axis';
import { Hysteresis, OneEuro, Settler, ZoneSelector } from './filters';

export type AirSource = 'hand' | 'mouth';

export interface Calibration {
  valves: [Axis, Axis, Axis];
  /** Lips together (0) to parted (1). */
  blow: Axis;
  /** Narrow, low-note mouth (0) to wide, high-note mouth (1). */
  register: Axis;
  /** 0 while `blow` and `register` are still the built-in guesses. */
  mouthVersion: number;
}

const finger = (zero: number): Axis => ({ weights: [1, 1, 0.5], zero, span: 0.8 });

/** Bump when the mouth features change meaning, so old calibrations are redone. */
export const MOUTH_VERSION = 2;

/** Used until the player calibrates. */
export const DEFAULT_CALIBRATION: Calibration = {
  // A relaxed ring finger sits more bent than the other two.
  valves: [finger(0.65), finger(0.65), finger(0.78)],
  blow: { weights: [0, 1], zero: 0.015, span: 0.04 },
  register: { weights: [1, 0], zero: 0.4, span: 0.35 },
  mouthVersion: 0,
};

/** Image heights that map to the bottom and top of the register zones. */
export const REACH = { low: 0.2, high: 0.8 };
/** How far through its calibrated travel a finger switches its valve. */
const VALVE_DOWN_AT = 0.4;
const VALVE_UP_AT = 0.25;
/** Share of the calibrated mouth range you can fall short by at each end. */
const MOUTH_SLACK = 0.12;
const LOST_AFTER_MS = 200;
const VALVE_WAIT_MS = 50;
const PARTIAL_WAIT_MS = 120;

const sameValves = (a: Valves, b: Valves) => a.every((v, i) => v === b[i]);

/** Trust the left/right labels, or image position if both hands got the same one. */
export function assignHands(hands: TrackedHand[]): { left?: TrackedHand; right?: TrackedHand } {
  if (hands.length >= 2 && hands[0].side === hands[1].side) {
    // The image is not mirrored, so the player's right hand is on its left.
    const [right, left] = hands.slice(0, 2).sort((a, b) => a.image[0].x - b.image[0].x);
    return { left, right };
  }
  return { left: hands.find((h) => h.side === 'Left'), right: hands.find((h) => h.side === 'Right') };
}

/** Turns tracking frames into one coherent PlayState per frame. */
export class Controller {
  /** Continuous reading, 0 (low) to 1 (high), for the display. */
  registerPosition = 0;

  private readonly pressFilters = [0, 1, 2].map(() => new OneEuro(4, 2));
  private readonly pressed = [0, 1, 2].map(() => new Hysteresis(VALVE_DOWN_AT, VALVE_UP_AT));
  private readonly valves = new Settler<Valves>([false, false, false], VALVE_WAIT_MS, sameValves);
  private readonly registerFilter = new OneEuro(2, 4);
  private readonly zones = new ZoneSelector(PARTIAL_COUNT);
  private readonly partial = new Settler(0, PARTIAL_WAIT_MS);
  private readonly pinch = new Hysteresis(-0.35, -0.5);
  private readonly mouthBlow = new Hysteresis(0.6, 0.4);
  private blowing = false;
  private airSeen = -Infinity;

  constructor(public calibration: Calibration = DEFAULT_CALIBRATION, readonly source: AirSource = 'hand') {}

  get state(): PlayState {
    return { valves: this.valves.value, partial: this.partial.value, blowing: this.blowing };
  }

  update(frame: Frame): PlayState {
    if (frame.kind === 'hand') this.updateHands(frame);
    else if (this.source === 'mouth') this.updateMouth(frame);
    if (frame.t - this.airSeen > LOST_AFTER_MS) this.blowing = false;
    return this.state;
  }

  private updateHands(frame: HandFrame) {
    const { left, right } = assignHands(frame.hands);
    if (right) this.updateValves(right, frame.t);
    if (left && this.source === 'hand') {
      this.airSeen = frame.t;
      this.blowing = this.pinch.update(-pinchGap(left.image, frame.aspect));
      this.updateRegister((palmHeight(left.image) - REACH.low) / (REACH.high - REACH.low), frame.t);
    }
  }

  private updateValves(hand: TrackedHand, t: number) {
    let moving = false;
    const target = VALVE_FINGERS.map((mcp, i) => {
      const raw = project(this.calibration.valves[i], fingerFeatures(hand.world, mcp));
      const p = this.pressFilters[i].update(raw, t);
      const down = this.pressed[i].update(p);
      // Is this valve on its way to switching, but not there yet?
      const v = this.pressFilters[i].velocity;
      moving ||= down ? p < 0.7 && v < -2 : p > 0.05 && v > 2;
      return down;
    }) as unknown as Valves;
    this.valves.update(target, moving, t);
  }

  private updateMouth(frame: FaceFrame) {
    if (!frame.mouth) return;
    this.airSeen = frame.t;
    this.blowing = this.mouthBlow.update(project(this.calibration.blow, frame.mouth.features));
    // Followed even in silence, so a note starts in the right register. The end
    // zones are centred slightly inside the calibrated poses, to avoid straining.
    const raw = project(this.calibration.register, frame.mouth.features);
    const p = (raw - MOUTH_SLACK) / (1 - 2 * MOUTH_SLACK);
    this.updateRegister((0.5 + p * (PARTIAL_COUNT - 1)) / PARTIAL_COUNT, frame.t);
  }

  private updateRegister(value: number, t: number) {
    this.registerPosition = Math.min(1, Math.max(0, this.registerFilter.update(value, t)));
    this.partial.update(this.zones.update(this.registerPosition), Math.abs(this.registerFilter.velocity) > 1, t);
  }
}
