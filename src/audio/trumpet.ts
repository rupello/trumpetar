import type { LoopedSample } from './samples';
import { FIRST_MIDI, NOTE_COUNT, splitNotes } from './samples';

interface Voice { source: AudioBufferSourceNode; gain: GainNode }

/** A monophonic trumpet: one note at a time, slurred while the air keeps going. */
export class Trumpet {
  private voice: Voice | null = null;
  private midi: number | null = null;

  private constructor(readonly context: AudioContext,
    private readonly samples: (LoopedSample & { buffer: AudioBuffer })[]) {}

  static async load(url: string): Promise<Trumpet> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load the trumpet samples (HTTP ${response.status})`);
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    const samples = splitNotes(decoded.getChannelData(0), decoded.sampleRate).map((sample) => {
      const buffer = context.createBuffer(1, sample.data.length, decoded.sampleRate);
      buffer.copyToChannel(sample.data, 0);
      return { ...sample, buffer };
    });
    return new Trumpet(context, samples);
  }

  /** Sound this note, or null for silence. Returns true if anything changed. */
  set(midi: number | null): boolean {
    if (midi === this.midi) return false;
    const slurred = this.midi !== null;
    this.midi = midi;
    if (midi === null) {
      this.fadeOut(0.12);
    } else {
      this.fadeOut(0.03);
      this.start(midi, slurred);
    }
    return true;
  }

  /** Delay from scheduling a sound to hearing it, in ms. */
  get outputDelay(): number {
    return (this.context.outputLatency || this.context.baseLatency || 0) * 1000;
  }

  private start(midi: number, slurred: boolean) {
    const index = Math.min(NOTE_COUNT - 1, Math.max(0, midi - FIRST_MIDI));
    const sample = this.samples[index];
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = 2 ** ((midi - FIRST_MIDI - index) / 12);
    source.loop = true;
    source.loopStart = sample.loopStart;
    source.loopEnd = sample.loopEnd;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(sample.gain, now + (slurred ? 0.03 : 0.004));
    source.connect(gain).connect(this.context.destination);
    source.start(now, slurred ? sample.loopStart : sample.attack);
    this.voice = { source, gain };
  }

  private fadeOut(seconds: number) {
    if (!this.voice) return;
    const { source, gain } = this.voice;
    const now = this.context.currentTime;
    const level = gain.gain.value;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(level, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.stop(now + seconds + 0.01);
    source.onended = () => gain.disconnect();
    this.voice = null;
  }
}
