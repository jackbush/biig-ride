import generated from "../data/generated.json";
import seed from "../data/seed.json";
import type { Anchor, Item } from "../data/schema";

export type Stamp = "booked" | "done" | "skipped";

export interface Plan {
  route: string[]; // ordered: items and anchors on the road
  shelf: string[]; // items not in this trip (yet)
  days: Record<string, number>; // per-item override of recommended days
  stamps: Record<string, Stamp>;
}

export interface Stop {
  id: string;
  n: number; // number on the pin
  anchor?: Anchor;
  item?: Item;
  start: string; // ISO date the stop starts
  end: string; // ISO date the next thing can start
  days: number;
  drive: { min: number; km: number; travelDays: number } | null;
  slack?: number; // fixed anchors: spare days before it (negative = overrun)
}

type Data = {
  items: Item[];
  anchors: Anchor[];
  stops: string[];
  matrix: { min: (number | null)[][]; km: (number | null)[][] };
};
const data = generated as unknown as Data;

export const items = new Map(data.items.map((i) => [i.id, i]));
export const anchors = new Map(data.anchors.map((a) => [a.id, a]));
const stopIndex = new Map(data.stops.map((id, i) => [id, i]));

const KEY = "nz-plan-v1";

export function seedPlan(): Plan {
  const route = (seed.route as string[]).filter((id) => items.has(id) || anchors.has(id));
  for (const a of anchors.keys()) if (!route.includes(a)) route.push(a);
  const onRoute = new Set(route);
  return { route, shelf: [...items.keys()].filter((id) => !onRoute.has(id)), days: {}, stamps: {} };
}

export function loadPlan(): Plan {
  let saved: Plan | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {}
  if (!saved?.route) return seedPlan();
  // the data may have changed since the plan was saved: drop gone ids, shelve new ones
  const known = (id: string) => items.has(id) || anchors.has(id);
  const route = saved.route.filter(known);
  for (const a of anchors.keys()) if (!route.includes(a)) route.push(a);
  const shelf = saved.shelf.filter((id) => items.has(id) && !route.includes(id));
  for (const id of items.keys()) if (!route.includes(id) && !shelf.includes(id)) shelf.push(id);
  return { route, shelf, days: saved.days ?? {}, stamps: saved.stamps ?? {} };
}

export function savePlan(plan: Plan) {
  try {
    localStorage.setItem(KEY, JSON.stringify(plan));
  } catch {}
}

// ---------- dates ----------

export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const diffDays = (a: string, b: string) =>
  Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

const fmt = new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "short", timeZone: "UTC" });
export const shortDate = (iso: string) => fmt.format(new Date(iso + "T00:00:00Z"));

// ---------- driving ----------

// A short drive folds into the day; a long one costs a day of travel.
export const travelDaysFor = (min: number) => (min <= 180 ? 0 : min <= 420 ? 1 : 2);

function departFrom(id: string) {
  return anchors.get(id)?.end ? `${id}:end` : id;
}

export function drive(fromId: string, toId: string) {
  const a = stopIndex.get(departFrom(fromId));
  const b = stopIndex.get(toId);
  if (a == null || b == null) return null;
  const min = data.matrix.min[a][b];
  const km = data.matrix.km[a][b];
  if (min == null || km == null) return null;
  return { min, km, travelDays: travelDaysFor(min) };
}

export const daysFor = (plan: Plan, id: string) =>
  plan.days[id] ?? items.get(id)?.days ?? anchors.get(id)?.days ?? 1;

export function schedule(plan: Plan): Stop[] {
  const first = anchors.get(plan.route[0]);
  let cursor = first?.fixed ? first.date : "2026-12-26";
  const stops: Stop[] = [];
  plan.route.forEach((id, i) => {
    const anchor = anchors.get(id);
    const item = items.get(id);
    const d = i > 0 ? drive(plan.route[i - 1], id) : null;
    const arrive = addDays(cursor, d?.travelDays ?? 0);
    const days = daysFor(plan, id);
    const stop: Stop = { id, n: i + 1, anchor, item, start: arrive, end: arrive, days, drive: d };
    if (anchor?.fixed) {
      stop.slack = diffDays(arrive, anchor.date);
      stop.start = anchor.date;
    }
    stop.end = addDays(stop.start, days);
    // running late past a fixed date pushes everything after it too
    cursor = anchor?.fixed && stop.slack! < 0 ? addDays(arrive, days) : stop.end;
    stops.push(stop);
  });
  return stops;
}
