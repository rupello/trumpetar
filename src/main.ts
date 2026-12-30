import { Trumpet } from './audio/trumpet';
import type { AirSource } from './control/controller';
import { Controller, DEFAULT_CALIBRATION } from './control/controller';
import type { Session } from './control/session';
import type { PlayState, Valves } from './music/notes';
import { midiFor, noteName, PARTIAL_COUNT } from './music/notes';
import { Camera } from './tracking/camera';
import { Tracker } from './tracking/tracker';
import type { FaceFrame, Frame, HandFrame, TaskKind } from './tracking/types';
import { calibrate, loadCalibration, saveCalibration } from './ui/calibrate';
import { drawOverlay } from './ui/overlay';
import { drawScore } from './ui/score';

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const video = $<HTMLVideoElement>('#video');
const overlay = $<HTMLCanvasElement>('#overlay');
const sourceSelect = $<HTMLSelectElement>('#source');
const transposeSelect = $<HTMLSelectElement>('#transpose');
const cameraSelect = $<HTMLSelectElement>('#camera');
const startButton = $<HTMLButtonElement>('#start');
const calibrateButton = $<HTMLButtonElement>('#calibrate');
const recordButton = $<HTMLButtonElement>('#record');
const valveElements = [...document.querySelectorAll<SVGGElement>('.valve')];

const say = (text: string) => { $('#message').textContent = text; };
const report = (error: unknown) => {
  console.error(error);
  say(error instanceof Error ? error.message : String(error));
};

let trumpet: Trumpet | null = null;
let calibration = loadCalibration(DEFAULT_CALIBRATION);
let controller = new Controller(calibration);
let hands: HandFrame | null = null;
let face: FaceFrame | null = null;
let latency = 0;
let recording: Frame[] | null = null;
const trackers = new Map<TaskKind, Tracker>();
const listeners = new Set<(frame: Frame) => void>();

// --- Playing: camera and keyboard feed one state, which drives one voice. ---

const keys = { valves: [false, false, false], blowing: false, partial: null as number | null };

function currentState(): PlayState {
  const tracked = controller.state;
  return {
    valves: tracked.valves.map((v, i) => v || keys.valves[i]) as unknown as Valves,
    blowing: tracked.blowing || keys.blowing,
    partial: keys.partial ?? tracked.partial,
  };
}

function play(capturedAt?: number) {
  const { valves, partial, blowing } = currentState();
  const midi = blowing ? midiFor(valves, partial) + Number(transposeSelect.value) : null;
  const changed = trumpet?.set(midi) ?? false;
  if (changed && midi !== null && capturedAt !== undefined) {
    const total = performance.now() - capturedAt + trumpet!.outputDelay;
    latency = latency ? latency + 0.2 * (total - latency) : total;
  }
}

function onFrame(frame: Frame) {
  if (frame.kind === 'hand') hands = frame;
  else face = frame;
  // Moving the tracked register takes over again from the number keys.
  const before = controller.state.partial;
  controller.update(frame);
  if (controller.state.partial !== before) keys.partial = null;
  play(frame.t);
  recording?.push(frame);
  listeners.forEach((listener) => listener(frame));
}

function onKey(event: KeyboardEvent, down: boolean) {
  if (event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
  const valve = ['j', 'k', 'l'].indexOf(event.key.toLowerCase());
  const partial = Number(event.key) - 1;
  if (valve >= 0) keys.valves[valve] = down;
  else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) keys.blowing = down;
  else if (down && event.key !== ' ' && partial >= 0 && partial < PARTIAL_COUNT) keys.partial = partial;
  else return;
  event.preventDefault();
  play();
}
window.addEventListener('keydown', (e) => onKey(e, true));
window.addEventListener('keyup', (e) => onKey(e, false));
window.addEventListener('blur', () => {
  keys.valves.fill(false);
  keys.blowing = false;
  play();
});

// --- Display: separate from playing, so drawing can never delay a note. ---

let drawn = '';
function draw() {
  const state = currentState();
  drawOverlay(overlay, controller, state, hands, controller.source === 'mouth' ? face : null);
  valveElements.forEach((el, i) => {
    el.classList.toggle('down', state.valves[i]);
    el.style.setProperty('--press', String(Math.max(controller.press[i], keys.valves[i] ? 1 : 0)));
  });
  const midi = midiFor(state.valves, state.partial);
  const key = `${midi} ${state.blowing}`;
  if (key !== drawn) {
    drawn = key;
    drawScore($<SVGSVGElement>('#score'), midi, state.blowing);
    $('#note').textContent = noteName(midi);
    $('#note').classList.toggle('on', state.blowing);
    $('#trumpet').classList.toggle('blowing', state.blowing);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);

const camera = new Camera(video, (t) => trackers.forEach((tracker) => tracker.submit(video, t)));

setInterval(() => {
  if (!trackers.size) return;
  const models = [...trackers].map(([kind, t]) => `${kind} ${t.inferenceMs.toFixed(0)} ms ${t.delegate}`).join(', ');
  $('#stats').textContent = `${camera.fps.toFixed(0)} fps · ${models}${latency ? ` · camera to sound ≈ ${latency.toFixed(0)} ms` : ''}`;
}, 500);

// --- Setup and controls ---

// Match the stage to the camera's real shape (phones are often portrait).
video.addEventListener('resize', () => {
  if (!video.videoWidth) return;
  overlay.height = Math.round((overlay.width * video.videoHeight) / video.videoWidth);
  $('#stage').style.setProperty('--shape', String(video.videoWidth / video.videoHeight));
});

async function useSource(source: AirSource) {
  controller = new Controller(calibration, source);
  keys.partial = null;
  play();
  calibrateButton.textContent = source === 'mouth' ? 'Calibrate mouth' : 'Calibrate valves';
  for (const kind of source === 'mouth' ? (['hand', 'face'] as const) : (['hand'] as const)) {
    if (trackers.has(kind)) continue;
    const tracker = new Tracker(kind, onFrame, report);
    trackers.set(kind, tracker);
    try {
      await tracker.ready;
    } catch (error) {
      tracker.stop();
      trackers.delete(kind);
      throw error;
    }
  }
  if (sourceSelect.value === 'hand') {
    trackers.get('face')?.stop();
    trackers.delete('face');
    face = null;
  }
}

/** Loads the sound; must be called from a click or key press. */
let loadingSound: Promise<void> | null = null;
const loadSound = () => loadingSound ??= Trumpet.load(new URL('audio/trumpet.mp3', document.baseURI).href)
  .then(async (loaded) => { trumpet = loaded; await loaded.context.resume(); })
  .catch((error) => { loadingSound = null; report(error); });
window.addEventListener('keydown', () => void loadSound(), { once: true });

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  say('Loading hand tracking…');
  const sound = loadSound();
  try {
    await camera.start();
    await listCameras();
    await useSource(sourceSelect.value as AirSource);
    await sound;
    $('#welcome').hidden = true;
    cameraSelect.disabled = calibrateButton.disabled = recordButton.disabled = false;
    if (trumpet) say(localStorage.length ? '' : 'Tip: calibrate the valves to fit your hand');
    setTimeout(() => { if ($('#message').textContent?.startsWith('Tip')) say(''); }, 5000);
    if (controller.source === 'mouth' && !calibration.mouthVersion) await runCalibration();
  } catch (error) {
    startButton.disabled = false;
    report(error instanceof DOMException && error.name === 'NotAllowedError'
      ? new Error('Camera access was blocked. Allow it in your browser, then try again.') : error);
  }
});

async function listCameras() {
  cameraSelect.replaceChildren(...(await Camera.list()).map((d, i) =>
    new Option(d.label || `Camera ${i + 1}`, d.deviceId, false, d.deviceId === camera.deviceId)));
}
cameraSelect.addEventListener('change', () => { camera.start(cameraSelect.value).catch(report); });
transposeSelect.addEventListener('change', () => play());

sourceSelect.addEventListener('change', async () => {
  if (!trackers.size) return;
  sourceSelect.disabled = true;
  try {
    const source = sourceSelect.value as AirSource;
    if (source === 'mouth') say('Loading mouth tracking…');
    await useSource(source);
    say('');
    if (source === 'mouth' && !calibration.mouthVersion) await runCalibration();
  } catch (error) {
    sourceSelect.value = 'hand';
    await useSource('hand').catch(report);
    report(error);
  } finally {
    sourceSelect.disabled = false;
  }
});

async function runCalibration() {
  calibrateButton.disabled = sourceSelect.disabled = true;
  try {
    calibration = await calibrate(controller.source === 'mouth' ? 'mouth' : 'valves', calibration, (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }, say);
    saveCalibration(calibration);
    controller = new Controller(calibration, controller.source);
    say('Calibrated');
    setTimeout(() => { if ($('#message').textContent === 'Calibrated') say(''); }, 2000);
  } catch (error) {
    report(error);
  } finally {
    calibrateButton.disabled = sourceSelect.disabled = false;
  }
}
calibrateButton.addEventListener('click', () => void runCalibration());

recordButton.addEventListener('click', () => {
  if (!recording) {
    recording = [];
    recordButton.textContent = 'Stop and save';
    return;
  }
  const session: Session = { source: controller.source, calibration, frames: recording };
  recording = null;
  recordButton.textContent = 'Record session';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(session)], { type: 'application/json' }));
  link.download = `trumpetar-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
});
