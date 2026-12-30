import type { Frame, TaskKind } from './types';
import type { WorkerReply, WorkerRequest } from './worker';

/**
 * Runs one landmark model in its own worker. Only one frame is ever in flight;
 * if the camera outpaces the model, just the newest frame is kept, so delay
 * can't build up.
 */
export class Tracker {
  inferenceMs = 0;
  delegate = '';
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private busy = true;
  private waiting: { video: HTMLVideoElement; t: number } | null = null;
  private lastT = 0;
  readonly ready: Promise<void>;

  constructor(kind: TaskKind, private readonly onFrame: (frame: Frame) => void, onError: (message: string) => void) {
    this.ready = new Promise((resolve, reject) => {
      let started = false;
      const fail = (message: string) => (started ? onError(message) : reject(new Error(message)));
      this.worker.onerror = (e) => fail(e.message || 'Tracking worker failed to load');
      this.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        this.busy = false;
        if (data.type === 'ready') {
          started = true;
          this.delegate = data.delegate;
          resolve();
        } else if (data.type === 'error') {
          fail(data.message);
        } else {
          this.inferenceMs += 0.1 * (data.inferenceMs - this.inferenceMs);
          this.onFrame(data.frame);
        }
        if (this.waiting) this.submit(this.waiting.video, this.waiting.t);
      };
    });
    this.send({ type: 'init', kind, modelUrl: new URL(`models/${kind}_landmarker.task`, document.baseURI).href });
  }

  submit(video: HTMLVideoElement, t: number) {
    if (this.busy) {
      this.waiting = { video, t };
      return;
    }
    this.waiting = null;
    if (t <= this.lastT) return;
    this.lastT = t;
    this.busy = true;
    createImageBitmap(video).then(
      (bitmap) => this.send({ type: 'frame', bitmap, t }, [bitmap]),
      () => { this.busy = false; },
    );
  }

  stop() { this.worker.terminate(); }

  private send(message: WorkerRequest, transfer: Transferable[] = []) {
    this.worker.postMessage(message, transfer);
  }
}
