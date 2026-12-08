// Downloads terrain tiles for NZ into public/map/terrain for offline hillshade.
import { NZ_BBOX, lonLatToTile, fetchTile, pool } from "./lib/terrain.mjs";

const MAX_Z = 10;
const dir = "public/map/terrain";
const [w, s, e, n] = NZ_BBOX;
const tasks = [];
for (let z = 0; z <= MAX_Z; z++) {
  const [x0, y0] = lonLatToTile(w, n, z).map(Math.floor);
  const [x1, y1] = lonLatToTile(e, s, z).map(Math.floor);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tasks.push(() => fetchTile(z, x, y, dir));
}
console.log(`${tasks.length} tiles`);
await pool(tasks, 12);
console.log("done");
