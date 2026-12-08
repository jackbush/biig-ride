import mountain from "lucide-static/icons/mountain.svg?raw";
import footprints from "lucide-static/icons/footprints.svg?raw";
import bike from "lucide-static/icons/bike.svg?raw";
import tent from "lucide-static/icons/tent.svg?raw";
import waves from "lucide-static/icons/waves.svg?raw";
import car from "lucide-static/icons/car.svg?raw";
import mapPin from "lucide-static/icons/map-pin.svg?raw";
import repeat from "lucide-static/icons/repeat.svg?raw";
import moveRight from "lucide-static/icons/move-right.svg?raw";
import arrowLeftRight from "lucide-static/icons/arrow-left-right.svg?raw";
import ship from "lucide-static/icons/ship.svg?raw";
import x from "lucide-static/icons/x.svg?raw";
import rotateCcw from "lucide-static/icons/rotate-ccw.svg?raw";
import gripVertical from "lucide-static/icons/grip-vertical.svg?raw";
import externalLink from "lucide-static/icons/external-link.svg?raw";
import plus from "lucide-static/icons/plus.svg?raw";
import minus from "lucide-static/icons/minus.svg?raw";
import type { Mode, Shape } from "../data/schema";

// Lucide ships a fixed 24px size and class; let CSS size them.
const clean = (svg: string) =>
  svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s(width|height)="24"/g, "")
    .replace(/class="[^"]*"/, 'class="icon" aria-hidden="true" focusable="false"')
    .trim();

export const icon = {
  x: clean(x),
  reset: clean(rotateCcw),
  grip: clean(gripVertical),
  link: clean(externalLink),
  plus: clean(plus),
  minus: clean(minus),
  ferry: clean(ship),
};

export const modeIcon: Record<Mode, string> = {
  hike: clean(mountain),
  run: clean(footprints),
  mtb: clean(bike),
  bikepack: clean(tent),
  kayak: clean(waves),
  drive: clean(car),
  other: clean(mapPin),
};

export const modeLabel: Record<Mode, string> = {
  hike: "Hike",
  run: "Run",
  mtb: "MTB",
  bikepack: "Bikepack",
  kayak: "Paddle",
  drive: "Drive",
  other: "Other",
};

export const shapeIcon: Record<Shape, string> = {
  loop: clean(repeat),
  oneway: clean(moveRight),
  outback: clean(arrowLeftRight),
  point: clean(mapPin),
};

export const shapeLabel: Record<Shape, string> = {
  loop: "Loop",
  oneway: "A to B",
  outback: "Out and back",
  point: "Place",
};
