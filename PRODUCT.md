# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro 6, vanilla CSS, MapLibre with a local PMTiles basemap. Runs locally (`npm run dev` or a built folder) with no internet. Tracks and research are in the repo; the map tiles (~425 MB) are fetched once by `npm run fetch:map` and gitignored. This replaces the old Europe tour site completely.

## Users

Jack, planning a summer in New Zealand on a 24-hour flight with no internet. He has a 4x4, a Mason hardtail with bikepacking bags, and wants to hike, trail run and mountain bike. Technically good on a bike, fit, happy wild camping.

## Product Purpose

Turn a pile of recommendations into a trip. Every place or route is one item; dragging items into an order turns them into dated days on a calendar and numbered pins on a map. Success is landing in Christchurch with an order he believes in and enough detail on each item to just go.

## Positioning

Time and space are split. The left side is the plan in time (an ordered, draggable list with dates); the right side is the same plan in space (a map of NZ with numbered pins). Changing one changes the other. This is an experiment Jack may turn into a product, so everything is hard-coded for this trip but the data lives in plain JSON with a schema that could serve another trip.

## Operating Context

- Laptop on a plane, offline, for hours at a time.
- Fixed dates: Christmas in Christchurch (25 Dec 2026), Camp A Low Hum in the Wairarapa (last weekend of Feb 2027). Free between, about 26 Dec to 25 Feb.
- Soft stop: Mt Maunganui to see a friend, any time on the North Island leg.
- Order of travel: pick up the car in Christchurch, South Island first, car ferry across Cook Strait, North Island, finish in the Wairarapa.
- Start with the lowest physical load and build up to the hard stuff.

## Capabilities and Constraints

- Items are hikes, runs, rides, bikepacking routes, paddles and places. Each has a start point, a shape (loop, or A to B), distance, climb, possible modes with a recommended one, recommended days, Dec–Feb weather averages, a bucket-list rating, a physical load rating, and longer notes (key sights, history, elevation profile, booking needs).
- Anchors (Christmas, Mt Maunganui, Camp A Low Hum, the ferry) sit in the list but behave differently from activities.
- The list computes dates from the order and recommended days, plus drive time between items, and flags when a stretch overruns an anchor.
- The order is saved in the browser so it survives a reload.
- Map tiles are cached to about zoom 11 for all of NZ. Tracks come from public GPX/GeoJSON sources.

## Evidence on Hand

- A friend's list of recommendations across both islands (in the conversation that started this rebuild).
- Trello card "nz adventure summer": bikepacking.com routes TOTS NZ, Hopkins Valley Overnighter, St Bathans Traverse, No 8 Wired; MTB Trails Trust ride list and the Paparoa Track.
- Extra MTB and bikepacking picks from research are tagged as suggested so they can be told apart.
- No photos yet. Nothing personal (reviews, trip reports, quotes) gets invented.

## Product Principles

- Time and space are two views of one plan; neither is the master.
- Every item should be enough to act on with no signal: where to start, how long, what it needs booking.
- The plan ramps from easy to hard. Load is a first-class number, not a footnote.
- Hard-code this trip, but keep data and UI separate so it could become a product.
