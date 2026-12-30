export interface Vec3 { x: number; y: number; z: number }

export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_MCP = 5;
export const INDEX_TIP = 8;
export const MIDDLE_MCP = 9;
export const PINKY_MCP = 17;
/** First landmark (MCP) of the fingers that press valves 1, 2 and 3. */
export const VALVE_FINGERS = [5, 9, 13] as const;

export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const length = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
export const distance = (a: Vec3, b: Vec3) => length(sub(a, b));

/** Angle between two directions, in degrees. */
export function angle(a: Vec3, b: Vec3): number {
  const m = length(a) * length(b);
  if (m === 0) return 0;
  const cos = (a.x * b.x + a.y * b.y + a.z * b.z) / m;
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

const palm = (p: Vec3[]) => distance(p[WRIST], p[MIDDLE_MCP]);

/**
 * How far a finger is pressed, as three roughly 0–1 values that all rise as it
 * goes down: knuckle bend, finger curl, and fingertip pulled toward the wrist.
 * Takes metric (world) landmarks, so camera distance and aspect ratio drop out.
 */
export function fingerFeatures(world: Vec3[], mcp: number): number[] {
  const proximal = sub(world[mcp + 1], world[mcp]);
  const distal = sub(world[mcp + 3], world[mcp + 2]);
  return [
    angle(sub(world[mcp], world[WRIST]), proximal) / 90,
    angle(proximal, distal) / 90,
    2 - distance(world[mcp + 3], world[WRIST]) / palm(world),
  ];
}

/** Thumb-to-index gap in palm lengths. Takes normalised image landmarks. */
export function pinchGap(image: Vec3[], aspect: number): number {
  const square = (p: Vec3): Vec3 => ({ x: p.x * aspect, y: p.y, z: p.z * aspect });
  const p = image.map(square);
  return distance(p[THUMB_TIP], p[INDEX_TIP]) / palm(p);
}

/** Vertical centre of the palm in the image, 0 (bottom) to 1 (top). */
export function palmHeight(image: Vec3[]): number {
  return 1 - (image[WRIST].y + image[INDEX_MCP].y + image[PINKY_MCP].y) / 3;
}
