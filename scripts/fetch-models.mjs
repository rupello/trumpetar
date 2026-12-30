// Downloads the MediaPipe models into assets/models (git-ignored) if missing.
import { access, mkdir, rename, writeFile } from 'node:fs/promises';

const BASE = 'https://storage.googleapis.com/mediapipe-models';
const dir = new URL('../assets/models/', import.meta.url);
await mkdir(dir, { recursive: true });

for (const name of ['hand_landmarker', 'face_landmarker']) {
  const target = new URL(`${name}.task`, dir);
  if (await access(target).then(() => true, () => false)) continue;
  console.log(`Downloading ${name}…`);
  const res = await fetch(`${BASE}/${name}/${name}/float16/1/${name}.task`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const partial = new URL(`${name}.part`, dir);
  await writeFile(partial, Buffer.from(await res.arrayBuffer()));
  await rename(partial, target);
}
