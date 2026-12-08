import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LayerSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Protocol } from "pmtiles";
import { layers, namedFlavor } from "@protomaps/basemaps";
import { items, type Stop } from "./plan";
import { shapeIcon, icon } from "./icons";

const base = new URL(import.meta.env.BASE_URL.replace(/\/?$/, "/"), location.origin).href;
const NZ_BBOX: [number, number, number, number] = [166.2, -47.4, 178.7, -34.3];
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Vite prebundles maplibre, which breaks its own worker lookup; hand it the file instead.
maplibregl.setWorkerUrl(workerUrl);
maplibregl.addProtocol("pmtiles", new Protocol().tile);

export interface MapApi {
  render(stops: Stop[], shelf: string[]): void;
  highlight(id: string | null, fly?: boolean): void;
}

export function createMap(el: HTMLElement, onPick: (id: string) => void): MapApi {
  // Quieter than the stock dark flavour so the route and pins carry the colour.
  const flavor = { ...namedFlavor("dark"), background: css("--ground"), earth: css("--earth"), water: css("--water") };
  const basemap = layers("nz", flavor, { lang: "en" }) as LayerSpecification[];
  const waterAt = basemap.findIndex((l) => l.id === "water");
  basemap.splice(waterAt, 0, {
    id: "hillshade",
    type: "hillshade",
    source: "terrain",
    paint: {
      "hillshade-exaggeration": 0.45,
      "hillshade-shadow-color": "#05070a",
      "hillshade-highlight-color": "#3a4250",
      "hillshade-accent-color": "#0c0f13",
    },
  } as LayerSpecification);

  const map = new maplibregl.Map({
    container: el,
    bounds: [
      [166.3, -47.3],
      [178.6, -34.4],
    ],
    fitBoundsOptions: { padding: 24 },
    maxBounds: [
      [160, -50],
      [185, -31],
    ],
    attributionControl: { compact: true, customAttribution: "© OpenStreetMap · Protomaps · Terrain: Mapzen/AWS" },
    style: {
      version: 8,
      glyphs: `${base}map/fonts/{fontstack}/{range}.pbf`,
      sprite: `${base}map/sprites/dark`,
      sources: {
        nz: { type: "vector", url: `pmtiles://${base}map/nz.pmtiles`, attribution: "" },
        terrain: {
          type: "raster-dem",
          tiles: [`${base}map/terrain/{z}/{x}/{y}.png`],
          encoding: "terrarium",
          tileSize: 256,
          maxzoom: 10,
          bounds: NZ_BBOX, // only what scripts/fetch-terrain.mjs downloaded
        },
      },
      layers: basemap,
    },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");

  const ready = new Promise<void>((r) => map.on("load", () => r()));
  const markers = new Map<string, { marker: maplibregl.Marker; el: HTMLElement }>();
  let current: string | null = null;

  ready.then(() => {
    map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "routes-shelf",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "planned"], false],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": css("--ink-3"), "line-width": 1.5, "line-opacity": 0.55, "line-dasharray": [2, 2] },
    });
    map.addLayer({
      id: "routes-casing",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "planned"], true],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": css("--ground"), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 4, 12, 7] },
    });
    map.addLayer({
      id: "routes-planned",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "planned"], true],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": css("--road"), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2, 12, 4] },
    });
    map.addLayer({
      id: "routes-hot",
      type: "line",
      source: "routes",
      filter: ["==", ["get", "id"], ""],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": css("--hot"), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 3.5, 12, 6] },
    });
  });

  function pinEl(id: string, n: number | null, kind: "item" | "anchor", shape: string) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `pin pin--${kind}${n == null ? " pin--shelf" : ""}`;
    el.dataset.id = id;
    el.innerHTML =
      kind === "anchor"
        ? `<span class="pin__n">${n ?? ""}</span>`
        : n == null
          ? `<span class="pin__glyph">${shape}</span>`
          : `<span class="pin__n">${n}</span><span class="pin__glyph">${shape}</span>`;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      onPick(id);
    });
    return el;
  }

  return {
    async render(stops, shelf) {
      await ready;
      for (const { marker } of markers.values()) marker.remove();
      markers.clear();

      const features: GeoJSON.Feature[] = [];
      const add = (id: string, el: HTMLElement, lon: number, lat: number, z: number) => {
        el.style.zIndex = String(z);
        const marker = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([lon, lat]).addTo(map);
        markers.set(id, { marker, el });
      };

      shelf.forEach((id) => {
        const it = items.get(id)!;
        add(id, pinEl(id, null, "item", shapeIcon[it.shape]), it.start.lon, it.start.lat, 1);
        if (it.line) features.push({ type: "Feature", properties: { id, planned: false }, geometry: { type: "LineString", coordinates: it.line } });
      });
      stops.forEach((s) => {
        if (s.anchor) {
          const el = pinEl(s.id, s.n, "anchor", "");
          if (s.anchor.id === "ferry") el.insertAdjacentHTML("beforeend", `<span class="pin__glyph">${icon.ferry}</span>`);
          add(s.id, el, s.anchor.place.lon, s.anchor.place.lat, 3);
        } else if (s.item) {
          const it = s.item;
          add(s.id, pinEl(s.id, s.n, "item", shapeIcon[it.shape]), it.start.lon, it.start.lat, 2);
          if (it.line) features.push({ type: "Feature", properties: { id: s.id, planned: true }, geometry: { type: "LineString", coordinates: it.line } });
        }
      });
      (map.getSource("routes") as GeoJSONSource).setData({ type: "FeatureCollection", features });
      this.highlight(current);
    },

    highlight(id, fly = false) {
      current = id;
      for (const [mid, { el }] of markers) {
        el.classList.toggle("is-hot", mid === id);
        el.style.zIndex = mid === id ? "10" : el.classList.contains("pin--shelf") ? "1" : "2";
      }
      if (map.getLayer("routes-hot")) map.setFilter("routes-hot", ["==", ["get", "id"], id ?? ""]);
      if (!fly || !id) return;
      const it = items.get(id);
      if (it?.line?.length) {
        const b = new maplibregl.LngLatBounds();
        it.line.forEach((c) => b.extend(c));
        b.extend([it.start.lon, it.start.lat]);
        map.fitBounds(b, { padding: 80, maxZoom: 12, duration: 700 });
      } else {
        const m = markers.get(id)?.marker.getLngLat();
        if (m) map.easeTo({ center: m, zoom: Math.max(map.getZoom(), 9), duration: 700 });
      }
    },
  };
}
