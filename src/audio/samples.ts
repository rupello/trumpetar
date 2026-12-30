/** assets/audio/trumpet.mp3 holds chromatic 4-second notes starting at F#3. */
export const FIRST_MIDI = 54;
export const NOTE_COUNT = 43;
const NOTE_SECONDS = 4;

export interface LoopedSample {
  data: Float32Array<ArrayBuffer>;
  /** Seconds. Tongued notes start at `attack`; slurred ones at `loopStart`. */
  attack: number;
  loopStart: number;
  loopEnd: number;
  /** Evens out the loudness differences between the recordings. */
  gain: number;
}

const rms = (x: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / (to - from));
};

export function prepareSample(source: Float32Array, rate: number): LoopedSample {
  const data = new Float32Array(source);
  const loopStart = Math.round(rate);
  const sustain = rms(data, loopStart, loopStart * 2) || 1;

  // Skip slow swells: begin 30 ms before the note reaches 60% of full level.
  const block = Math.round(rate * 0.005);
  let onset = 0;
  while (onset < loopStart && rms(data, onset, onset + block) < 0.6 * sustain) onset += block;
  const attack = Math.max(0, onset / rate - 0.03);

  // Find the loop end whose lead-in best matches the lead-in to loopStart…
  const fade = Math.round(rate * 0.05);
  const target = Math.round(rate * 2.5);
  let loopEnd = target;
  let best = -Infinity;
  for (let end = target; end < target + rate * 0.03; end++) {
    let cross = 0;
    let energy = 0;
    for (let i = 1; i <= fade; i += 4) {
      cross += data[loopStart - i] * data[end - i];
      energy += data[end - i] ** 2;
    }
    const score = cross / Math.sqrt(energy || 1);
    if (score > best) [best, loopEnd] = [score, end];
  }
  // …then blend the two so the jump back is seamless.
  for (let i = 1; i <= fade; i++) {
    const keep = i / fade;
    data[loopEnd - i] = data[loopEnd - i] * keep + data[loopStart - i] * (1 - keep);
  }
  return { data, attack, loopStart: loopStart / rate, loopEnd: loopEnd / rate, gain: 0.15 / sustain };
}

export function splitNotes(all: Float32Array, rate: number): LoopedSample[] {
  const size = Math.round(NOTE_SECONDS * rate);
  return Array.from({ length: NOTE_COUNT }, (_, i) => prepareSample(all.subarray(i * size, (i + 1) * size), rate));
}
