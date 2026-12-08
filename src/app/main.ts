import { loadPlan, savePlan, schedule, seedPlan, shortDate, diffDays, type Plan } from "./plan";
import { createList } from "./list";
import { createMap } from "./map";
import { createModal } from "./modal";

let plan: Plan = loadPlan();
let stops = schedule(plan);

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const list = createList($("#route"), $("#shelf"), {
  onReorder(route, shelf) {
    // Christmas is where the car gets picked up, so it always leads
    route = ["xmas", ...route.filter((id) => id !== "xmas")];
    update({ ...plan, route, shelf });
  },
  onOpen: (id) => open(id),
  onHover: (id) => map.highlight(id ?? modal.openId),
});

const map = createMap($("#map"), (id) => {
  list.highlight(id, true);
  map.highlight(id);
});

const modal = createModal($<HTMLDialogElement>("#sheet"), {
  setDays(id, days) {
    update({ ...plan, days: { ...plan.days, [id]: days } });
  },
  setStamp(id, stamp) {
    const stamps = { ...plan.stamps };
    if (stamp) stamps[id] = stamp;
    else delete stamps[id];
    update({ ...plan, stamps });
  },
  toggleShelf(id) {
    const onRoute = plan.route.includes(id);
    update(
      onRoute
        ? { ...plan, route: plan.route.filter((r) => r !== id), shelf: [...plan.shelf, id] }
        : { ...plan, route: [...plan.route, id], shelf: plan.shelf.filter((r) => r !== id) },
    );
  },
});

$("#sheet").addEventListener("close", () => {
  map.highlight(null);
  list.highlight(null);
});

function open(id: string) {
  list.highlight(id);
  map.highlight(id, true);
  modal.open(id, plan, stops);
}

function summary() {
  const last = stops.at(-1)!;
  const calh = stops.find((s) => s.id === "calh");
  const onRoad = stops.filter((s) => s.item).length;
  const days = diffDays(stops[0].start, last.end);
  $("#sum-stops").textContent = String(onRoad);
  $("#sum-days").textContent = String(days);
  $("#sum-range").textContent = `${shortDate(stops[0].start)} – ${shortDate(last.end)}`;
  const slack = $("#sum-slack");
  if (calh?.slack != null) {
    slack.textContent = calh.slack < 0 ? `${-calh.slack} over` : `${calh.slack} spare`;
    slack.dataset.state = calh.slack < 0 ? "over" : calh.slack < 3 ? "tight" : "spare";
  }
  $("#shelf-count").textContent = String(plan.shelf.length);
}

function update(next: Plan) {
  plan = next;
  savePlan(plan);
  stops = schedule(plan);
  list.render(stops, plan);
  map.render(stops, plan.shelf);
  modal.refresh(plan, stops);
  summary();
}

$("#reset").addEventListener("click", () => {
  if (confirm("Put the road back to the starting draft? Your order, days and stamps go.")) update(seedPlan());
});

update(plan);
