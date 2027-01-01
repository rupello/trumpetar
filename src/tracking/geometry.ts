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

const palm = (p: Vec3[]) => distance(p[WRIST], p[MIDDLE_MCP]);

/**
 * How far a fingertip is below its own knuckle, in palm lengths: about -0.6 for
 * a relaxed finger and 0 or more when pressed. "Below" means toward the wrist,
 * so moving or tilting the whole hand changes nothing. Takes image landmarks.
 */
export function tipDrop(image: Vec3[], aspect: number, mcp: number): number {
  const up = { x: (image[MIDDLE_MCP].x - image[WRIST].x) * aspect, y: image[MIDDLE_MCP].y - image[WRIST].y };
  const tip = { x: (image[mcp + 3].x - image[mcp].x) * aspect, y: image[mcp + 3].y - image[mcp].y };
  return -(tip.x * up.x + tip.y * up.y) / (up.x ** 2 + up.y ** 2 || 1);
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
