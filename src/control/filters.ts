/** Two-threshold switch: values in between leave the state alone. */
export class Hysteresis {
  on = false;
  constructor(private readonly onAt: number, private readonly offAt: number) {}
  update(value: number): boolean {
    this.on = this.on ? value > this.offAt : value >= this.onAt;
    return this.on;
  }
}

/** Splits 0–1 into equal zones; leaving a zone takes an extra `margin` of a zone. */
export class ZoneSelector {
  zone = 0;
  constructor(private readonly count: number, private readonly margin = 0.2) {}
  update(value: number): number {
    const v = value * this.count;
    if (v < this.zone - this.margin || v > this.zone + 1 + this.margin) {
      this.zone = Math.min(this.count - 1, Math.max(0, Math.floor(v)));
    }
    return this.zone;
  }
}

/** One Euro filter (Casiez et al. 2012): smooth when still, quick when moving. */
export class OneEuro {
  private x?: number;
  private dx = 0;
  private t = 0;
  constructor(private readonly minCutoff: number, private readonly beta: number) {}

  /** Smoothed rate of change in units per second. */
  get velocity() { return this.dx; }

  update(value: number, t: number): number {
    const dt = (t - this.t) / 1000;
    if (this.x === undefined || dt > 0.5) {
      this.dx = 0;
      this.x = value;
    } else if (dt > 0) {
      const alpha = (cutoff: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
      this.dx += alpha(5) * ((value - this.x) / dt - this.dx);
      this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx)) * (value - this.x);
    }
    this.t = t;
    return this.x;
  }
}

/**
 * Commits a change at once if the player is still, but waits up to `maxWait` ms
 * while something is mid-movement. This lets a multi-valve change land as one
 * note without slowing down simple changes.
 */
export class Settler<T> {
  private since: number | null = null;
  constructor(public value: T, private readonly maxWait: number,
    private readonly same: (a: T, b: T) => boolean = Object.is) {}

  update(target: T, moving: boolean, t: number): T {
    if (this.same(target, this.value)) {
      this.since = null;
    } else {
      this.since ??= t;
      if (!moving || t - this.since >= this.maxWait) {
        this.value = target;
        this.since = null;
      }
    }
    return this.value;
  }
}
