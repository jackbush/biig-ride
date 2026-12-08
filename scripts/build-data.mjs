// Turns the researched items into what the planner reads offline:
// track lines, elevation profiles, Dec–Feb weather and a drive-time matrix.
// Network responses are cached in data/cache so reruns are offline and quick.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { elevationAt } from "./lib/terrain.mjs";

const ITEMS_DIR = "src/data/items";
const OUT = "src/data/generated.json";
const CACHE = "data/cache";
const TERRAIN_CACHE = `${CACHE}/terrain`;
const PROFILE_Z = 12;

async function cached(key, fn) {
  const file = path.join(CACHE, "http", crypto.createHash("sha1").update(key).digest("hex") + ".json");
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {}
  const value = await fn();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value));
  return value;
}

async function getJson(url, init, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { ...init, headers: { "User-Agent": "nz-trip-planner/1.0 (personal, offline build)", ...init?.headers } });
    if (res.ok) return res.json();
    if (res.status === 400) throw new Error(`${url.slice(0, 120)} → 400 ${await res.text()}`);
    // Open-Meteo's archive counts a decade of days as many calls, so back off properly
    await new Promise((r) => setTimeout(r, (res.status === 429 ? 20000 : 2000) * (i + 1)));
  }
  throw new Error(`failed ${url.slice(0, 120)}`);
}

// ---------- geometry ----------

const R = 6371;
function haversine([lon1, lat1], [lon2, lat2]) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Douglas–Peucker in rough local metres.
function simplify(pts, tolM) {
  if (pts.length < 3) return pts;
  const k = 111320;
  const cos = Math.cos((pts[0][1] * Math.PI) / 180);
  const xy = pts.map(([lon, lat]) => [lon * k * cos, lat * k]);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let max = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * xy[i][0] - dx * xy[i][1] + bx * ay - by * ax) / len;
      if (d > max) [max, idx] = [d, i];
    }
    if (max > tolM) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

// Join a relation's ways in member order, flipping each to follow on from the last.
function stitch(waysIn) {
  const ways = waysIn.filter((w) => w.length);
  if (!ways.length) return [];
  const line = [...ways[0]];
  if (ways[1]) {
    // the first way may point backwards: flip it if its start is nearer the second way
    const near = (p) => Math.min(haversine(p, ways[1][0]), haversine(p, ways[1].at(-1)));
    if (near(line[0]) < near(line.at(-1))) line.reverse();
  }
  for (const w of ways.slice(1)) {
    const end = line.at(-1);
    line.push(...(haversine(end, w[0]) <= haversine(end, w.at(-1)) ? w : [...w].reverse()));
  }
  return line;
}

// The main OSM API, not Overpass: Overpass rate-limits hard and the API's /full
// gives everything a relation needs in one call.
const OSM = "https://api.openstreetmap.org/api/0.6";

async function osmFull(kind, id) {
  const url = `${OSM}/${kind}/${id}/full.json`;
  const data = await cached(url, () => getJson(url));
  const nodes = new Map();
  const ways = new Map();
  const rels = new Map();
  for (const e of data.elements) {
    if (e.type === "node") nodes.set(e.id, [e.lon, e.lat]);
    if (e.type === "way") ways.set(e.id, e.nodes);
    if (e.type === "relation") rels.set(e.id, e.members);
  }
  return { nodes, ways, rels };
}

// side trips, high-tide alternatives, access tracks and the return lane of a split way
const SKIP_ROLES = /alternative|excursion|approach|connection|backward|stop|platform/;

// Ways as node-id lists, plus every node's position.
async function relationWays(id, acc = { ways: [], nodes: new Map(), seen: new Set() }, depth = 0) {
  const { nodes, ways, rels } = await osmFull("relation", id);
  for (const [k, v] of nodes) acc.nodes.set(k, v);
  for (const m of rels.get(id) ?? []) {
    if (SKIP_ROLES.test(m.role)) continue;
    if (m.type === "way" && ways.has(m.ref) && !acc.seen.has(m.ref)) {
      acc.seen.add(m.ref);
      acc.ways.push(ways.get(m.ref));
    }
    // super-routes hold their stages as child relations
    if (m.type === "relation" && depth < 2) await relationWays(m.ref, acc, depth + 1);
  }
  return acc;
}

async function idWays(ids) {
  const acc = { ways: [], nodes: new Map() };
  for (const id of ids) {
    const { nodes, ways } = await osmFull("way", id);
    for (const [k, v] of nodes) acc.nodes.set(k, v);
    if (ways.has(id)) acc.ways.push(ways.get(id));
  }
  return acc;
}

// Shortest path over the ways between the points nearest start and end. Relations
// often bundle branch trails, so stitching their members would wander up every one.
function pathBetween({ ways, nodes }, from, to) {
  const adj = new Map();
  const link = (a, b) => {
    const d = haversine(nodes.get(a), nodes.get(b));
    (adj.get(a) ?? adj.set(a, []).get(a)).push([b, d]);
    (adj.get(b) ?? adj.set(b, []).get(b)).push([a, d]);
  };
  for (const w of ways) for (let i = 1; i < w.length; i++) if (nodes.has(w[i - 1]) && nodes.has(w[i])) link(w[i - 1], w[i]);
  const nearest = (p) => {
    let best = null;
    let bd = Infinity;
    for (const n of adj.keys()) {
      const d = haversine(nodes.get(n), p);
      if (d < bd) [best, bd] = [n, d];
    }
    return best;
  };
  const a = nearest(from);
  const b = nearest(to);
  const dist = new Map([[a, 0]]);
  const prev = new Map();
  const heap = [[0, a]];
  const push = (x) => {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, n] = pop();
    if (n === b) break;
    if (d > (dist.get(n) ?? Infinity)) continue;
    for (const [m, w] of adj.get(n) ?? []) {
      if (d + w < (dist.get(m) ?? Infinity)) {
        dist.set(m, d + w);
        prev.set(m, n);
        push([d + w, m]);
      }
    }
  }
  if (!dist.has(b)) return null; // the ways don't join up
  const path = [b];
  while (path[0] !== a) path.unshift(prev.get(path[0]));
  return path.map((n) => nodes.get(n));
}

function toLine(acc, it) {
  if (it.shape === "oneway" && it.end) {
    const p = pathBetween(acc, [it.start.lon, it.start.lat], [it.end.lon, it.end.lat]);
    let km = 0;
    for (let i = 1; i < (p?.length ?? 0); i++) km += haversine(p[i - 1], p[i]);
    // far shorter than published means it cut through a road or a gap; stitch instead
    if (p && p.length > 1 && !(it.distanceKm && km < 0.6 * it.distanceKm)) return p;
  }
  return stitch(acc.ways.map((w) => w.map((n) => acc.nodes.get(n)).filter(Boolean)));
}

async function gpxFile(p) {
  const xml = await fs.readFile(p, "utf8");
  // a GPX may carry the same line twice, as a route and a track; take the track
  const read = (tag) => {
    const pts = [];
    for (const m of xml.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "g"))) {
      const lat = m[0].match(/\blat="([-\d.]+)"/);
      const lon = m[0].match(/\blon="([-\d.]+)"/);
      if (lat && lon) pts.push([+lon[1], +lat[1]]);
    }
    return pts;
  };
  const pts = read("trkpt").length ? read("trkpt") : read("rtept");
  if (!pts.length) throw new Error(`${p} has no points`);
  return pts;
}

async function profileOf(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + haversine(line[i - 1], line[i]));
  const total = cum[cum.length - 1];
  const N = Math.min(300, Math.max(40, Math.round(total * 4)));
  const out = [];
  let j = 0;
  for (let s = 0; s <= N; s++) {
    const d = (total * s) / N;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const t = cum[j + 1] > cum[j] ? (d - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    const lon = line[j][0] + (line[j + 1][0] - line[j][0]) * t;
    const lat = line[j][1] + (line[j + 1][1] - line[j][1]) * t;
    out.push([+d.toFixed(2), Math.max(0, Math.round(await elevationAt(lon, lat, PROFILE_Z, TERRAIN_CACHE)))]);
  }
  // light smoothing to take the pixel noise out of the climb total
  const sm = out.map(([d], i) => {
    const w = out.slice(Math.max(0, i - 2), i + 3);
    return [d, Math.round(w.reduce((a, [, e]) => a + e, 0) / w.length)];
  });
  let climb = 0;
  for (let i = 1; i < sm.length; i++) climb += Math.max(0, sm[i][1] - sm[i - 1][1]);
  return { profile: sm, totalKm: +total.toFixed(1), climbM: Math.round(climb) };
}

// ---------- weather ----------

async function weatherAt({ lat, lon }) {
  const la = lat.toFixed(2);
  const lo = lon.toFixed(2);
  const url =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${la}&longitude=${lo}` +
    `&start_date=2015-12-01&end_date=2025-02-28&timezone=Pacific%2FAuckland` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max`;
  const d = await cached(url, () => getJson(url));
  const { time, temperature_2m_max: tx, temperature_2m_min: tn, precipitation_sum: pr, wind_speed_10m_max: wd } = d.daily;
  const idx = time.map((t, i) => [t, i]).filter(([t]) => ["12", "01", "02"].includes(t.slice(5, 7))).map(([, i]) => i);
  const months = new Set(idx.map((i) => time[i].slice(0, 7))).size;
  const mean = (a) => idx.reduce((s, i) => s + (a[i] ?? 0), 0) / idx.length;
  return {
    station: `ERA5 reanalysis at ${la}, ${lo}, Dec–Feb 2015–2025`,
    tMaxC: +mean(tx).toFixed(1),
    tMinC: +mean(tn).toFixed(1),
    rainDays: +(idx.filter((i) => pr[i] >= 1).length / months).toFixed(1),
    rainMm: Math.round(idx.reduce((s, i) => s + (pr[i] ?? 0), 0) / months),
    windKmh: Math.round(mean(wd)),
  };
}

// ---------- drive matrix ----------

async function driveMatrix(points) {
  const coords = points.map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
  const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration,distance`;
  const d = await cached(url, () => getJson(url));
  if (d.code !== "Ok") throw new Error(`OSRM ${d.code}`);
  return {
    min: d.durations.map((r) => r.map((s) => (s == null ? null : Math.round(s / 60)))),
    km: d.distances.map((r) => r.map((m) => (m == null ? null : Math.round(m / 1000)))),
  };
}

// ---------- main ----------

const files = (await fs.readdir(ITEMS_DIR)).filter((f) => f.endsWith(".json")).sort();
const items = [];
for (const f of files) items.push(...JSON.parse(await fs.readFile(path.join(ITEMS_DIR, f), "utf8")));
const anchors = JSON.parse(await fs.readFile("src/data/anchors.json", "utf8"));

const seen = new Set();
for (const it of items) {
  if (seen.has(it.id)) throw new Error(`duplicate id ${it.id}`);
  seen.add(it.id);
}

const problems = [];
for (const it of items) {
  process.stdout.write(`${it.id} `);
  try {
    let line = null;
    const t = it.track;
    if (t?.type === "osm-relation") line = toLine(await relationWays(t.id), it);
    else if (t?.type === "osm-ways") line = toLine(await idWays(t.ids), it);
    else if (t?.type === "file") line = await gpxFile(t.path);
    if (line && line.length > 1) {
      // an out-and-back track is mapped one way; walk it back for the profile
      let oneWay = 0;
      for (let i = 1; i < line.length; i++) oneWay += haversine(line[i - 1], line[i]);
      const mappedOneWay = it.shape === "outback" && (!it.distanceKm || Math.abs(2 * oneWay - it.distanceKm) < Math.abs(oneWay - it.distanceKm));
      const p = await profileOf(mappedOneWay ? [...line, ...[...line].reverse()] : line);
      it.profile = p.profile;
      it.measured = { km: p.totalKm, climbM: p.climbM };
      it.line = simplify(line, 25).map(([lo, la]) => [+lo.toFixed(5), +la.toFixed(5)]);
      if (it.distanceKm && Math.abs(p.totalKm - it.distanceKm) / it.distanceKm > 0.35)
        problems.push(`${it.id}: track ${p.totalKm} km vs researched ${it.distanceKm} km`);
    } else if (it.shape !== "point") problems.push(`${it.id}: no track`);
  } catch (e) {
    problems.push(`${it.id}: track failed (${e.message})`);
  }
  try {
    it.weather = await weatherAt(it.start);
  } catch (e) {
    problems.push(`${it.id}: weather failed (${e.message})`);
  }
}

// Drive matrix over every place the car can be: item starts, then anchor ends.
const stops = [
  ...items.map((it) => ({ id: it.id, ...it.start })),
  ...anchors.flatMap((a) => [{ id: a.id, ...a.place }, ...(a.end ? [{ id: `${a.id}:end`, ...a.end }] : [])]),
];
const matrix = await driveMatrix(stops);

await fs.writeFile(OUT, JSON.stringify({ built: new Date().toISOString(), items, anchors, stops: stops.map((s) => s.id), matrix }));
console.log(`\n\n${items.length} items, ${anchors.length} anchors → ${OUT}`);
if (problems.length) console.log("Check:\n  " + problems.join("\n  "));
