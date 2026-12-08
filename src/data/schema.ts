// Item data model. Research files in src/data/items/*.json are arrays of RawItem;
// scripts/ add the derived fields (track geometry, profile, weather, drive times).

export type Island = "south" | "north";
export type Mode = "hike" | "run" | "mtb" | "bikepack" | "kayak" | "drive" | "other";
export type Shape = "loop" | "oneway" | "outback" | "point";
export type Source = "friend" | "trello" | "suggested";

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface ModeOption {
  mode: Mode;
  days: number;
  note: string;
}

export type TrackRef =
  | { type: "osm-relation"; id: number }
  | { type: "osm-ways"; ids: number[] }
  | { type: "file"; path: string } // repo-relative, under data/tracks-raw/
  | null;

export interface RawItem {
  id: string; // kebab-case, unique across all files
  name: string;
  region: string; // e.g. "Nelson Lakes", "Coromandel"
  island: Island;
  shape: Shape;
  start: Place; // where you park the car
  end?: Place; // only for oneway
  distanceKm: number | null; // whole route; null for a place/activity
  climbM: number | null; // total ascent
  highPointM: number | null;
  modes: ModeOption[]; // every way to do it
  recommendedMode: Mode;
  days: number; // recommended days on the ground, incl. a rest/weather day if needed
  load: 1 | 2 | 3 | 4 | 5; // physical load: 1 beach day, 3 big day out, 5 multi-day alpine/remote
  bucket: 1 | 2 | 3 | 4 | 5; // bucket-list-ness
  source: Source;
  recommendedBy?: string; // friend's words, paraphrased short, if source is friend
  booking: { required: boolean; note: string };
  summary: string; // one or two sentences
  highlights: string[]; // key sights, 3-6
  history: string; // short paragraph, Māori and settler history where relevant
  logistics: string; // access road (4x4?), shuttles, water, camping, dogs/bikes rules
  hazards: string; // river crossings, exposure, sandflies, tides, closures
  season: string; // anything specific to Dec–Feb
  links: { label: string; url: string }[];
  track: TrackRef;
}

export interface Weather {
  station: string; // "ERA5 grid near <start>"
  tMaxC: number;
  tMinC: number;
  rainDays: number; // days per month with >= 1mm
  rainMm: number; // per month
  windKmh: number; // mean daily max
}

export interface Item extends RawItem {
  line?: [number, number][]; // simplified [lon, lat]
  profile?: [number, number][]; // [km, metres]
  weather?: Weather;
}

export interface Anchor {
  id: string;
  name: string;
  kind: "anchor";
  date: string; // ISO, first day
  days: number;
  fixed: boolean; // fixed date vs flexible slot
  place: Place;
  end?: Place; // the ferry lands somewhere else
  note: string;
}
