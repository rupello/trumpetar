import type { PlayState } from '../music/notes';
import { midiFor } from '../music/notes';
import type { Frame } from '../tracking/types';
import type { AirSource, Calibration } from './controller';
import { Controller } from './controller';

/** A recorded performance. Add `expected` by hand to use one as a test. */
export interface Session {
  source: AirSource;
  calibration: Calibration;
  frames: Frame[];
  /** MIDI notes in order, counting each tongued or slurred change once. */
  expected?: number[];
}

/** Runs a session through the controller and lists the notes it would play. */
export function replay(session: Session): { t: number; midi: number }[] {
  const controller = new Controller(session.calibration, session.source);
  const notes: { t: number; midi: number }[] = [];
  let sounding: number | null = null;
  for (const frame of session.frames) {
    const state: PlayState = controller.update(frame);
    const midi = state.blowing ? midiFor(state.valves, state.partial) : null;
    if (midi !== null && midi !== sounding) notes.push({ t: frame.t, midi });
    sounding = midi;
  }
  return notes;
}
