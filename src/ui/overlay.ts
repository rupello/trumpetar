import type { Controller } from '../control/controller';
import { assignHands, REACH } from '../control/controller';
import type { PlayState } from '../music/notes';
import { PARTIAL_COUNT } from '../music/notes';
import type { Vec3 } from '../tracking/geometry';
import { INDEX_TIP, THUMB_TIP, VALVE_FINGERS } from '../tracking/geometry';
import type { FaceFrame, HandFrame } from '../tracking/types';

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
const BRASS = '#f0b93a';
const PALE = 'rgba(255,255,255,.7)';

/** Draws on top of the mirrored video, flipping x to match it. */
export function drawOverlay(canvas: HTMLCanvasElement, controller: Controller, state: PlayState,
  hands: HandFrame | null, face: FaceFrame | null) {
  const { width: w, height: h } = canvas;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const at = (p: Vec3): [number, number] => [(1 - p.x) * w, p.y * h];
  const trace = (points: Vec3[]) => {
    g.beginPath();
    points.forEach((p) => g.lineTo(...at(p)));
  };
  const dot = (p: Vec3, radius: number, colour: string) => {
    g.beginPath();
    g.arc(...at(p), radius, 0, Math.PI * 2);
    g.fillStyle = colour;
    g.fill();
  };
  const skeleton = (points: Vec3[]) => {
    g.strokeStyle = PALE;
    g.lineWidth = 3;
    for (const bone of BONES) { trace(bone.map((i) => points[i])); g.stroke(); }
  };

  const { left, right } = assignHands(hands?.hands ?? []);
  if (right) {
    skeleton(right.image);
    VALVE_FINGERS.forEach((mcp, i) => {
      dot(right.image[mcp + 3], 8 + 8 * controller.press[i], state.valves[i] ? BRASS : PALE);
    });
  }
  drawZones(g, w, h, state);
  if (controller.source === 'hand' ? left : face?.mouth) {
    const y = h * (1 - REACH.low - controller.registerPosition * (REACH.high - REACH.low));
    g.fillStyle = BRASS;
    g.fillRect(0, y - 2, w * 0.12, 4);
  }
  if (controller.source === 'hand') {
    if (left) {
      skeleton(left.image);
      for (const tip of [THUMB_TIP, INDEX_TIP]) dot(left.image[tip], state.blowing ? 13 : 8, state.blowing ? BRASS : PALE);
    }
  } else if (face?.mouth) {
    trace(face.mouth.outline);
    g.closePath();
    g.strokeStyle = state.blowing ? BRASS : PALE;
    g.lineWidth = state.blowing ? 6 : 3;
    g.stroke();
  }
}

/** The register ladder, on the side where the mirrored left hand appears. */
function drawZones(g: CanvasRenderingContext2D, w: number, h: number, state: PlayState) {
  const size = ((REACH.high - REACH.low) * h) / PARTIAL_COUNT;
  g.font = '600 16px system-ui';
  for (let i = 0; i < PARTIAL_COUNT; i++) {
    const top = h * (1 - REACH.low) - (i + 1) * size;
    const active = i === state.partial;
    g.fillStyle = active ? 'rgba(240,185,58,.45)' : 'rgba(0,0,0,.35)';
    g.fillRect(0, top + 1, w * 0.08, size - 2);
    g.fillStyle = active ? '#fff' : PALE;
    g.fillText(String(i + 1), 12, top + size / 2 + 6);
  }
}
