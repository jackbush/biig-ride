# NZ summer planner — brief and plan

## Brief

**Job.** Jack plans an NZ summer (26 Dec 2026 – ~25 Feb 2027) offline on a 24h flight. Operate mode: a working tool, used for hours.

**Outcome.** An ordered list of items that turns into dated days and numbered map pins, with enough detail per item to act on with no signal.

**Direction: road atlas strip map, dark first.**
- The left list is drawn as a strip map: a road line runs down the list, items are stops, and the gap between stops is sized and labelled with drive time and km. Anchors (Xmas Chch, ferry, Mt Maunganui, Camp A Low Hum) are red shields that can't be dragged past their date.
- Dates sit in the margin like kilometre posts. Slack or overrun before each anchor is shown on the road.
- Pins on the map are numbered route shields (anchors as shields, items as pills, shelf as grey dots); loop items carry a loop glyph, A to B items an arrow. Clicking a pin highlights and scrolls to its stop; clicking a stop opens the modal.
- State stamps (booked, done, skipped) sit on the stop and stay visible.
- Palette: night-map ground, state-highway red for the route and selection, a green-to-brown ramp for physical load. Type: Overpass, bundled locally.
- Light variant follows later; dark is the design.

**Modal.** Distance, climb, shape, modes (hike / run / MTB / bikepack / paddle / drive) with the recommended one, recommended days, Dec–Feb weather (temp highs/lows, rain days, wind), bucket-list and load ratings, booking needs, key sights, history, elevation profile from the track.

**Boundaries.** Hard-coded for this trip, but data in JSON with a schema, UI reading it. No invented trip reports, quotes or photos. Suggested items tagged as suggested.

## Plan

- [x] Nuke the old Europe site (pages, layouts, gpx, dist); keep Astro 6 + repo history
- [x] Data schema (items, anchors, regions, drive-time matrix) in `src/data/`
- [x] Research: friend's list + Trello links (~45 items) + MTB-heavy suggestions (~15), via subagents per region
- [x] Tracks: GPX/GeoJSON per route, simplified; elevation profiles precomputed at build
- [x] Weather: Dec–Feb normals per item's nearest station
- [x] Drive times between all item start points (offline matrix)
- [x] Offline tiles for NZ to ~z11 (Protomaps PMTiles to z13 + Terrarium terrain to z10, not LINZ), size reported before download
- [x] Seed order: easy to hard, south then north, anchors respected
- [x] Planner UI: strip-map list (drag, dates, slack), MapLibre map (shields, highlight), modal
- [x] localStorage persistence of order and stamps; reset to seed
- [x] Verify offline (network off), impeccable detector, screenshots

## Review

- 73 items (friend list, Trello links, suggested MTB picks), 4 anchors. Seed order leaves 4 days spare before Camp A Low Hum.
- Verified in the browser: list, drag targets, modal, stamps and day stepper save to localStorage, pin and list highlight each other, no requests leave localhost, production build loads the map. Impeccable detector clean, `npm run check` clean.
- Not done: light theme. Drag tested with stepped pointer events (reorder, save, pin renumber); not by hand.
- Tracks that still disagree with published distances (partly mapped or including side trips): Mangawhai, Pinnacles, Wakamarina, Remutaka, Ben Lomond, Blue Lake, Avalanche Peak. The modal shows the published figure; the profile uses the mapped track.
- The GitHub Pages deploy has no tiles (gitignored), so the map is blank there. Local is the target.
