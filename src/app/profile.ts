// Elevation profile as inline SVG, metres against km.
export function profileSvg(profile: [number, number][]) {
  const W = 640;
  const H = 168;
  const pad = { l: 44, r: 8, t: 24, b: 24 };
  const km = profile.at(-1)![0] || 1;
  const els = profile.map(([, e]) => e);
  const lo = Math.max(0, Math.floor(Math.min(...els) / 100) * 100);
  const hi = Math.max(lo + 200, Math.ceil(Math.max(...els) / 100) * 100);
  const x = (d: number) => pad.l + (d / km) * (W - pad.l - pad.r);
  const y = (e: number) => pad.t + (1 - (e - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const line = profile.map(([d, e], i) => `${i ? "L" : "M"}${x(d).toFixed(1)},${y(e).toFixed(1)}`).join("");
  const area = `${line}L${x(km).toFixed(1)},${y(lo)}L${x(0)},${y(lo)}Z`;

  const step = niceStep(hi - lo, 4);
  const yTicks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) yTicks.push(v);
  const kStep = niceStep(km, 6);
  const xTicks: number[] = [];
  for (let v = 0; v <= km + 1e-6; v += kStep) xTicks.push(v);

  const peak = profile.reduce((a, b) => (b[1] > a[1] ? b : a));
  return `<svg class="profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="Elevation profile, ${lo} to ${hi} metres over ${km.toFixed(1)} km">
    ${yTicks.map((v) => `<line class="profile__grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="profile__tick" x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
    ${xTicks.map((v) => `<text class="profile__tick" x="${x(v)}" y="${H - 6}" text-anchor="middle">${Math.round(v)}</text>`).join("")}
    <text class="profile__tick" x="${W - pad.r}" y="${H - 6}" text-anchor="end">km</text>
    <path class="profile__area" d="${area}"/>
    <path class="profile__line" d="${line}"/>
    <circle class="profile__peak" cx="${x(peak[0])}" cy="${y(peak[1])}" r="3.5"/>
    <text class="profile__label" x="${Math.min(x(peak[0]), W - 60)}" y="${y(peak[1]) - 8}" text-anchor="middle">${peak[1]} m</text>
  </svg>`;
}

function niceStep(range: number, target: number) {
  const raw = range / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}
