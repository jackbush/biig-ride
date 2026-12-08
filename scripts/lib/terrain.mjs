// Terrarium elevation tiles from the AWS open data registry (Mapzen/Tilezen terrain).
// Used twice: served as raster-dem for hillshade, and sampled at build time for profiles.
import fs from "node:fs/promises";
import path from "node:path";
import { PNG } from "pngjs";

export const TERRAIN_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
export const NZ_BBOX = [166.2, -47.4, 178.7, -34.3]; // w, s, e, n

export function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  return [x, y];
}

export async function fetchTile(z, x, y, dir) {
  const file = path.join(dir, String(z), String(x), `${y}.png`);
  try {
    return await fs.readFile(file);
  } catch {}
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${TERRAIN_URL}/${z}/${x}/${y}.png`);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, buf);
      return buf;
    }
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw new Error(`terrain tile ${z}/${x}/${y} failed`);
}

const decoded = new Map();

// Elevation in metres at a point, bilinear-free nearest pixel at zoom z.
export async function elevationAt(lon, lat, z, dir) {
  const [fx, fy] = lonLatToTile(lon, lat, z);
  const x = Math.floor(fx);
  const y = Math.floor(fy);
  const key = `${z}/${x}/${y}`;
  let png = decoded.get(key);
  if (!png) {
    png = PNG.sync.read(await fetchTile(z, x, y, dir));
    decoded.set(key, png);
  }
  const px = Math.min(255, Math.floor((fx - x) * 256));
  const py = Math.min(255, Math.floor((fy - y) * 256));
  const i = (py * 256 + px) * 4;
  const d = png.data;
  return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768;
}

export async function pool(tasks, n) {
  let i = 0;
  const run = async () => {
    while (i < tasks.length) await tasks[i++]();
  };
  await Promise.all(Array.from({ length: n }, run));
}
