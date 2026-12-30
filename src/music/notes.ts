export type Valves = readonly [boolean, boolean, boolean];

/** Everything the player is doing at one instant. `partial` is 0 (lowest) to 5. */
export interface PlayState {
  valves: Valves;
  partial: number;
  blowing: boolean;
}

/** Open (no valves) notes as MIDI numbers: C4 G4 C5 E5 G5 C6. */
export const OPEN_NOTES = [60, 67, 72, 76, 79, 84] as const;
export const PARTIAL_COUNT = OPEN_NOTES.length;

/** Semitones each valve lowers the pitch. */
const VALVE_DROP = [2, 1, 3] as const;

export function midiFor(valves: Valves, partial: number): number {
  const drop = valves.reduce((sum, down, i) => sum + (down ? VALVE_DROP[i] : 0), 0);
  return OPEN_NOTES[partial] - drop;
}

const SPELLING = [
  ['C', ''], ['C', '#'], ['D', ''], ['E', 'b'], ['E', ''], ['F', ''],
  ['F', '#'], ['G', ''], ['G', '#'], ['A', ''], ['B', 'b'], ['B', ''],
] as const;

export interface SpelledNote {
  letter: string;
  accidental: '' | '#' | 'b';
  octave: number;
  /** Diatonic steps above E4, the bottom line of the treble staff. */
  staffStep: number;
}

export function spell(midi: number): SpelledNote {
  const [letter, accidental] = SPELLING[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  const staffStep = (octave - 4) * 7 + 'CDEFGAB'.indexOf(letter) - 2;
  return { letter, accidental, octave, staffStep };
}

export function noteName(midi: number): string {
  const { letter, accidental, octave } = spell(midi);
  return letter + accidental.replace('#', '♯').replace('b', '♭') + octave;
}
