import { anchors, daysFor, items, shortDate, type Plan, type Stamp, type Stop } from "./plan";
import { icon, modeIcon, modeLabel, shapeIcon, shapeLabel } from "./icons";
import { loadBar } from "./list";
import { profileSvg } from "./profile";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const para = (s: string) => (s ? `<p>${esc(s)}</p>` : "");
const bucketDots = (n: number) =>
  `<span class="dots" title="Bucket list ${n} of 5">${[1, 2, 3, 4, 5].map((i) => `<i${i <= n ? ' class="on"' : ""}></i>`).join("")}</span>`;

export interface ModalActions {
  setDays(id: string, days: number): void;
  setStamp(id: string, stamp: Stamp | null): void;
  toggleShelf(id: string): void;
}

export function createModal(dialog: HTMLDialogElement, actions: ModalActions) {
  let openId: string | null = null;

  dialog.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t === dialog) return dialog.close(); // backdrop
    const btn = t.closest<HTMLElement>("[data-act]");
    if (!btn || !openId) return;
    const act = btn.dataset.act!;
    if (act === "close") dialog.close();
    if (act === "days") actions.setDays(openId, Number(btn.dataset.days));
    if (act === "stamp") actions.setStamp(openId, (btn.getAttribute("aria-pressed") === "true" ? null : btn.dataset.stamp) as Stamp | null);
    if (act === "shelf") actions.toggleShelf(openId);
  });
  dialog.addEventListener("close", () => (openId = null));

  function stats(rows: [string, string][]) {
    return `<dl class="stats">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  }

  function render(id: string, plan: Plan, stops: Stop[]) {
    const stop = stops.find((s) => s.id === id);
    const when = stop ? `${shortDate(stop.start)} → ${shortDate(stop.end)}` : "Not on the road";
    const a = anchors.get(id);
    if (a) {
      return `<header class="sheet__head">
          <div><h2 class="sheet__title">${esc(a.name)}</h2><p class="sheet__sub">${when}</p></div>
          <button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon.x}</button>
        </header>
        <div class="sheet__body">${para(a.note)}${stats([
          ["Where", esc(a.place.name + (a.end ? ` → ${a.end.name}` : ""))],
          ["Date", a.fixed ? shortDate(a.date) : "Flexible"],
          ["Days", String(a.days)],
        ])}</div>`;
    }
    const it = items.get(id)!;
    const days = daysFor(plan, id);
    const stamp = plan.stamps[id];
    const onRoute = plan.route.includes(id);
    const w = it.weather;
    const measured = (it as { measured?: { km: number; climbM: number } }).measured;

    return `<header class="sheet__head">
        <div>
          <p class="sheet__sub">${esc(it.region)} · ${it.island === "south" ? "South Island" : "North Island"}${it.source === "suggested" ? ` · <span class="tag">Suggested</span>` : it.source === "trello" ? " · From your Trello" : ""}</p>
          <h2 class="sheet__title">${esc(it.name)}</h2>
          <p class="sheet__when">${stop ? `Stop ${stop.n} · ` : ""}${when}</p>
        </div>
        <button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon.x}</button>
      </header>

      <div class="sheet__controls">
        <div class="stepper" role="group" aria-label="Days">
          <button type="button" class="icon-btn" data-act="days" data-days="${Math.max(1, days - 1)}" aria-label="One day fewer" ${days <= 1 ? "disabled" : ""}>${icon.minus}</button>
          <span><b>${days}</b> day${days > 1 ? "s" : ""}${days !== it.days ? ` <small>(${it.days} suggested)</small>` : ""}</span>
          <button type="button" class="icon-btn" data-act="days" data-days="${days + 1}" aria-label="One more day">${icon.plus}</button>
        </div>
        <div class="stamps" role="group" aria-label="Status">
          ${(["booked", "done", "skipped"] as Stamp[]).map((s) => `<button type="button" class="chip chip--${s}" data-act="stamp" data-stamp="${s}" aria-pressed="${stamp === s}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}
        </div>
        <button type="button" class="btn" data-act="shelf">${onRoute ? "Take off the road" : "Add to the end of the road"}</button>
      </div>

      <div class="sheet__body">
        <p class="sheet__lede">${esc(it.summary)}</p>
        ${it.recommendedBy ? `<p class="said">Friend said: ${esc(it.recommendedBy)}</p>` : ""}

        ${stats([
          ["Shape", `<span class="inline-icon">${shapeIcon[it.shape]}</span>${shapeLabel[it.shape]}`],
          ["Distance", it.distanceKm ? `${it.distanceKm} km` : measured ? `${measured.km} km <small>track</small>` : "–"],
          ["Climb", it.climbM ? `${it.climbM.toLocaleString("en-NZ")} m` : measured ? `${measured.climbM.toLocaleString("en-NZ")} m <small>track</small>` : "–"],
          ["High point", it.highPointM ? `${it.highPointM.toLocaleString("en-NZ")} m` : "–"],
          ["Load", loadBar(it.load)],
          ["Bucket list", bucketDots(it.bucket)],
        ])}

        ${it.profile ? `<section><h3>Elevation</h3>${profileSvg(it.profile)}</section>` : ""}

        <section>
          <h3>Ways to do it</h3>
          <ul class="modes">${it.modes
            .map(
              (m) => `<li class="${m.mode === it.recommendedMode ? "is-rec" : ""}">
                <span class="modes__icon">${modeIcon[m.mode]}</span>
                <span class="modes__name">${modeLabel[m.mode]}${m.mode === it.recommendedMode ? ` <span class="tag tag--rec">Do this</span>` : ""}</span>
                <span class="modes__days">${m.days}d</span>
                <span class="modes__note">${esc(m.note)}</span>
              </li>`,
            )
            .join("")}</ul>
        </section>

        ${
          w
            ? `<section><h3>Dec–Feb weather</h3>${stats([
                ["Highs", `${Math.round(w.tMaxC)}°`],
                ["Lows", `${Math.round(w.tMinC)}°`],
                ["Rain days", `${Math.round(w.rainDays)} a month`],
                ["Rain", `${w.rainMm} mm a month`],
                ["Wind", `${w.windKmh} km/h gusts`],
              ])}<p class="fine">${esc(w.station)}. Valley floor at the start, so tops run colder and windier.</p></section>`
            : ""
        }

        <section class="${it.booking.required ? "booking is-required" : "booking"}">
          <h3>${it.booking.required ? "Book ahead" : "Booking"}</h3>${para(it.booking.note)}
        </section>

        ${it.highlights.length ? `<section><h3>What you'll see</h3><ul class="bullets">${it.highlights.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></section>` : ""}
        ${it.logistics ? `<section><h3>Getting there and doing it</h3>${para(it.logistics)}</section>` : ""}
        ${it.season ? `<section><h3>In summer</h3>${para(it.season)}</section>` : ""}
        ${it.hazards ? `<section><h3>Watch for</h3>${para(it.hazards)}</section>` : ""}
        ${it.history ? `<section><h3>History</h3>${para(it.history)}</section>` : ""}
        ${it.links.length ? `<section><h3>Links</h3><p class="fine">Need a connection.</p><ul class="links">${it.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}${icon.link}</a></li>`).join("")}</ul></section>` : ""}
      </div>`;
  }

  return {
    get openId() {
      return openId;
    },
    open(id: string, plan: Plan, stops: Stop[]) {
      openId = id;
      dialog.innerHTML = render(id, plan, stops);
      if (!dialog.open) dialog.showModal();
      dialog.querySelector<HTMLElement>(".sheet__body")?.scrollTo(0, 0);
    },
    refresh(plan: Plan, stops: Stop[]) {
      if (!openId) return;
      const body = dialog.querySelector(".sheet__body");
      const top = body?.scrollTop ?? 0;
      dialog.innerHTML = render(openId, plan, stops);
      dialog.querySelector(".sheet__body")?.scrollTo(0, top);
    },
  };
}

