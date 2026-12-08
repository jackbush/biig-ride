# NZ summer planner

A planner for Jack's NZ summer (26 Dec 2026 – end of Feb 2027) that runs offline on a laptop. Also an experiment in splitting a trip plan into time (an ordered list) and space (a map), which might become a product later. For now everything is hard-coded for this trip. Product context is in `PRODUCT.md`.

## Running it

```
npm install
npm run fetch:map   # once: ~425 MB of tiles and terrain into public/map (gitignored)
npm run data        # rebuild src/data/generated.json from the research files
npm run dev         # http://localhost:4321/biig-ride/
```

`npm run data` caches every network response in `data/cache/`, so after one online run it works offline.

## How it fits together

- `src/data/items/*.json`: the research. One array of items per region, shaped like `RawItem` in `src/data/schema.ts`. Edit these by hand.
- `src/data/anchors.json`: the fixed points (Christmas, ferry, Mt Maunganui, Camp A Low Hum). An anchor with `fixed: true` keeps its date. Its `slack` shows how many days are spare before it, or how far over.
- `src/data/seed.json`: the starting order, ramping from easy to hard. "Start over" goes back to it.
- `scripts/build-data.mjs`: adds what the UI needs to each item. That's track lines from OSM relations or GPX in `data/tracks-raw/`, elevation profiles sampled from Terrarium tiles, Dec–Feb weather from Open-Meteo's ERA5 archive, and a drive-time matrix from OSRM. Writes `src/data/generated.json`.
- `src/app/plan.ts`: plan state (route, shelf, day overrides, stamps), saved in localStorage, plus the schedule maths. A drive of up to 3h fits into the day, up to 7h costs a travel day, and anything longer costs two.
- `src/app/list.ts`: the left side, drawn as a road atlas strip map. Drag with SortableJS between the road and the "Off the road" shelf.
- `src/app/map.ts`: MapLibre with the Protomaps dark basemap from a local PMTiles file, and terrain hillshade.
- `src/app/modal.ts`: the item detail sheet.

## Design

The look is a road atlas strip map, dark first (it gets used in a plane cabin at night). State-highway red is the road and the route, sign yellow marks whatever you're pointing at, and physical load runs green to brown. The font is Overpass, bundled. Tokens live at the top of `src/styles/app.css`.

## Data rules

- Facts come from real sources. Unknown numbers stay null; don't invent them.
- Items Jack didn't bring are tagged `source: "suggested"`.
- Text is in Jack's voice (see the jack-voice skill).
