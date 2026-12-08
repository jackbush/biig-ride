import Sortable from "sortablejs";
import { items, shortDate, type Plan, type Stop } from "./plan";
import { icon, modeIcon, modeLabel, shapeIcon, shapeLabel } from "./icons";
import type { Item } from "../data/schema";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const hours = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`);

export const loadBar = (load: number) =>
  `<span class="load" data-load="${load}" title="Physical load ${load} of 5">${[1, 2, 3, 4, 5]
    .map((i) => `<i${i <= load ? ' class="on"' : ""}></i>`)
    .join("")}</span>`;

function gapHtml(s: Stop) {
  const parts: string[] = [];
  if (s.drive && s.drive.min > 0) {
    parts.push(`<span class="gap__drive">${hours(s.drive.min)} · ${s.drive.km} km</span>`);
    if (s.drive.travelDays) parts.push(`<span class="gap__travel">+${s.drive.travelDays} travel day${s.drive.travelDays > 1 ? "s" : ""}</span>`);
  }
  if (s.slack != null) {
    const cls = s.slack < 0 ? "over" : s.slack === 0 ? "tight" : "spare";
    const label = s.slack < 0 ? `${-s.slack} day${s.slack < -1 ? "s" : ""} over` : s.slack === 0 ? "On the day" : `${s.slack} day${s.slack > 1 ? "s" : ""} spare`;
    parts.push(`<span class="gap__slack gap__slack--${cls}">${label}</span>`);
  }
  // the road stretches with the drive, so long hauls look long
  const h = s.drive ? Math.min(96, Math.max(14, Math.round(s.drive.min / 5))) : 14;
  return `<div class="gap${s.drive?.travelDays ? " gap--travel" : ""}" style="--gap:${h}px">${parts.join("")}</div>`;
}

function itemMeta(it: Item) {
  return `<span class="meta">
    <span class="meta__mode" title="${modeLabel[it.recommendedMode]}">${modeIcon[it.recommendedMode]}</span>
    <span class="meta__shape" title="${shapeLabel[it.shape]}">${shapeIcon[it.shape]}</span>
    ${it.distanceKm ? `<span class="meta__num">${Math.round(it.distanceKm)} km</span>` : ""}
    ${it.climbM ? `<span class="meta__num">${it.climbM.toLocaleString("en-NZ")} m</span>` : ""}
    ${loadBar(it.load)}
  </span>`;
}

function stopHtml(s: Stop, plan: Plan) {
  const stamp = plan.stamps[s.id];
  const range = s.days > 1 ? `${shortDate(s.start)}<span>${s.days}d</span>` : `${shortDate(s.start)}<span>1d</span>`;
  if (s.anchor) {
    const a = s.anchor;
    return `<li class="stop stop--anchor${a.fixed ? " is-fixed" : ""}" data-id="${a.id}">
      ${s.n > 1 ? gapHtml(s) : ""}
      <div class="stop__row">
        <time class="stop__date" datetime="${s.start}">${range}</time>
        <span class="shield">${a.id === "ferry" ? icon.ferry : s.n}</span>
        <button type="button" class="stop__body" data-open="${a.id}">
          <span class="stop__name">${esc(a.name)}</span>
          <span class="stop__sub">${a.fixed ? "Fixed date" : "Flexible"} · ${esc(a.place.name)}${a.end ? ` → ${esc(a.end.name)}` : ""}</span>
        </button>
        ${a.fixed ? "" : `<span class="grip" aria-hidden="true">${icon.grip}</span>`}
      </div>
    </li>`;
  }
  const it = s.item!;
  return `<li class="stop${stamp ? ` is-${stamp}` : ""}" data-id="${it.id}">
    ${gapHtml(s)}
    <div class="stop__row">
      <time class="stop__date" datetime="${s.start}">${range}</time>
      <span class="node">${s.n}</span>
      <button type="button" class="stop__body" data-open="${it.id}">
        <span class="stop__name">${esc(it.name)}${stamp ? `<span class="stamp stamp--${stamp}">${stamp}</span>` : ""}</span>
        <span class="stop__sub">${esc(it.region)}${itemMeta(it)}</span>
      </button>
      <span class="grip" aria-hidden="true">${icon.grip}</span>
    </div>
  </li>`;
}

function shelfHtml(id: string) {
  const it = items.get(id)!;
  return `<li class="shelf-item" data-id="${id}">
    <button type="button" class="stop__body" data-open="${id}">
      <span class="stop__name">${esc(it.name)}${it.source === "suggested" ? `<span class="tag">Suggested</span>` : ""}</span>
      <span class="stop__sub">${esc(it.region)} · ${it.days}d${itemMeta(it)}</span>
    </button>
    <span class="grip" aria-hidden="true">${icon.grip}</span>
  </li>`;
}

export interface ListApi {
  render(stops: Stop[], plan: Plan): void;
  highlight(id: string | null, scroll?: boolean): void;
}

export function createList(
  routeEl: HTMLElement,
  shelfEl: HTMLElement,
  handlers: { onReorder: (route: string[], shelf: string[]) => void; onOpen: (id: string) => void; onHover: (id: string | null) => void },
): ListApi {
  const ids = (el: HTMLElement) => [...el.children].map((c) => (c as HTMLElement).dataset.id!).filter(Boolean);
  const common: Sortable.Options = {
    group: "plan",
    handle: ".stop__row, .shelf-item",
    filter: ".is-fixed",
    preventOnFilter: false,
    animation: 160,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    ghostClass: "is-ghost",
    chosenClass: "is-chosen",
    dragClass: "is-drag",
    delay: 120,
    delayOnTouchOnly: true,
    // pointer-driven drag: a real ghost row instead of the browser's faded snapshot
    forceFallback: true,
    fallbackOnBody: true,
    // anchors can move along the road but never off it, and nothing goes before Christmas
    onMove: (e) => {
      if (e.dragged.classList.contains("stop--anchor") && e.to === shelfEl) return false;
      const first = routeEl.firstElementChild;
      if (e.to === routeEl && e.related === first && !e.willInsertAfter) return false;
      return true;
    },
    onEnd: () => handlers.onReorder(ids(routeEl), ids(shelfEl)),
  };
  Sortable.create(routeEl, common);
  Sortable.create(shelfEl, { ...common, sort: false });

  for (const el of [routeEl, shelfEl]) {
    el.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-open]");
      if (b) handlers.onOpen(b.dataset.open!);
    });
    el.addEventListener("pointerover", (e) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>("[data-id]");
      handlers.onHover(li?.dataset.id ?? null);
    });
    el.addEventListener("pointerleave", () => handlers.onHover(null));
  }

  return {
    render(stops, plan) {
      routeEl.innerHTML = stops.map((s) => stopHtml(s, plan)).join("");
      const order = (id: string) => {
        const it = items.get(id)!;
        return `${it.island === "south" ? 0 : 1}${it.region}${it.name}`;
      };
      shelfEl.innerHTML = [...plan.shelf].sort((a, b) => order(a).localeCompare(order(b))).map(shelfHtml).join("");
    },
    highlight(id, scroll = false) {
      for (const el of document.querySelectorAll(".is-hot")) if (el.closest(".road, .shelf")) el.classList.remove("is-hot");
      if (!id) return;
      const li = document.querySelector<HTMLElement>(`.road [data-id="${id}"], .shelf [data-id="${id}"]`);
      if (!li) return;
      li.classList.add("is-hot");
      if (scroll) li.scrollIntoView({ block: "center", behavior: "smooth" });
    },
  };
}
