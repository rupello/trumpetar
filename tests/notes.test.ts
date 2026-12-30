import { expect, test } from 'vitest';
import type { Valves } from '../src/music/notes';
import { midiFor, noteName, spell } from '../src/music/notes';

const v = (s: string) => [...s].map((c) => c === 'D') as unknown as Valves;
const note = (partial: number, valves: string) => noteName(midiFor(v(valves), partial - 1));

test.each([
  [1, 'DDD', 'F♯3'], [1, 'UUU', 'C4'], [2, 'DUD', 'D4'], [2, 'UUU', 'G4'], [3, 'UDD', 'G♯4'],
  [4, 'DDU', 'C♯5'], [5, 'DUU', 'F5'], [6, 'DDU', 'A5'], [6, 'UUU', 'C6'],
])('partial %i with %s is %s, as in the original table', (partial, valves, expected) => {
  expect(note(partial, valves)).toBe(expected);
});

test('fingerings the original left out now play', () => {
  expect(note(3, 'DDD')).toBe('F♯4');
  expect(note(4, 'DDD')).toBe('B♭4');
});

test('staff positions', () => {
  expect(spell(64).staffStep).toBe(0); // E4, bottom line
  expect(spell(60).staffStep).toBe(-2); // middle C, one ledger line
  expect(spell(84).staffStep).toBe(12); // C6, two ledger lines above
});
