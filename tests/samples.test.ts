import { expect, test } from 'vitest';
import { prepareSample } from '../src/audio/samples';

const RATE = 44100;
const tone = (attack: number) => Float32Array.from({ length: RATE * 4 }, (_, i) =>
  0.4 * Math.min(1, i / (attack * RATE)) * Math.sin((2 * Math.PI * 220.5 * i) / RATE));

test('skips a slow swell but leaves a fast attack alone', () => {
  expect(prepareSample(tone(0.3), RATE).attack).toBeGreaterThan(0.1);
  expect(prepareSample(tone(0.01), RATE).attack).toBe(0);
});

test('the loop joins without a click', () => {
  const s = prepareSample(tone(0.01), RATE);
  const jump = Math.abs(s.data[Math.round(s.loopEnd * RATE) - 1] - s.data[Math.round(s.loopStart * RATE) - 1]);
  expect(jump).toBeLessThan(0.02);
});
