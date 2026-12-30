import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import { LIP_OUTLINE, mouthFeatures } from '../control/mouth';
import type { Frame, TaskKind } from './types';

export type WorkerRequest =
  | { type: 'init'; kind: TaskKind; modelUrl: string }
  | { type: 'frame'; bitmap: ImageBitmap; t: number };
export type WorkerReply =
  | { type: 'ready'; delegate: string }
  | { type: 'error'; message: string }
  | { type: 'result'; frame: Frame; inferenceMs: number };

type Detect = (image: ImageBitmap | OffscreenCanvas, t: number, aspect: number) => Frame;
let detect: Detect;

async function create(kind: TaskKind, modelAssetPath: string, delegate: 'GPU' | 'CPU'): Promise<Detect> {
  const files = { wasmLoaderPath, wasmBinaryPath };
  const options = { baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO' as const };
  if (kind === 'hand') {
    const task = await HandLandmarker.createFromOptions(files, { ...options, numHands: 2 });
    return (image, t, aspect) => {
      const r = task.detectForVideo(image, t);
      return {
        kind, t, aspect,
        hands: r.landmarks.map((points, i) => ({
          side: r.handedness[i][0].categoryName as 'Left' | 'Right',
          image: points.map(({ x, y, z }) => ({ x, y, z })),
          world: r.worldLandmarks[i].map(({ x, y, z }) => ({ x, y, z })),
        })),
      };
    };
  }
  const task = await FaceLandmarker.createFromOptions(files, options);
  return (image, t, aspect) => {
    const r = task.detectForVideo(image, t);
    const points = r.faceLandmarks[0];
    if (!points) return { kind, t, aspect, mouth: null };
    return {
      kind, t, aspect,
      mouth: {
        features: mouthFeatures(points, aspect),
        outline: LIP_OUTLINE.map((i) => ({ x: points[i].x, y: points[i].y, z: points[i].z })),
      },
    };
  };
}

const reply = (message: WorkerReply) => self.postMessage(message);

async function init(kind: TaskKind, modelUrl: string) {
  // The first inference compiles shaders and can take a second or two, so spend
  // it on a blank frame. This also shows up GPU trouble while we can fall back.
  const attempt = async (delegate: 'GPU' | 'CPU') => {
    const fn = await create(kind, modelUrl, delegate);
    const blank = new OffscreenCanvas(64, 48);
    blank.getContext('2d')!.fillRect(0, 0, 64, 48);
    fn(blank, 0, 4 / 3);
    detect = fn;
    reply({ type: 'ready', delegate });
  };
  try {
    await attempt('GPU');
  } catch (error) {
    console.warn('GPU tracking unavailable, using CPU', error);
    await attempt('CPU');
  }
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'init') return await init(data.kind, data.modelUrl);
    const { bitmap, t } = data;
    const start = performance.now();
    try {
      const frame = detect(bitmap, t, bitmap.width / bitmap.height);
      reply({ type: 'result', frame, inferenceMs: performance.now() - start });
    } finally {
      bitmap.close();
    }
  } catch (error) {
    reply({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
