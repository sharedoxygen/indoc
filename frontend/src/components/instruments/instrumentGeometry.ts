/** Shared geometry helpers for precision instrument faces. */

export function polar(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number,
  zeroAt = -90,
) {
  const rad = ((angleDeg + zeroAt) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/** Stable 1/2/5 scale for unbounded quantities; never normalize to the reading itself. */
export function scaleLimit(value: number | null | undefined, floor: number) {
  if (value == null || !Number.isFinite(value) || value <= floor) return floor;
  const base = 10 ** Math.floor(Math.log10(value));
  return base * (value <= 2 * base ? 2 : value <= 5 * base ? 5 : 10);
}

/** Degrees clockwise from north, matching the needle's SVG rotation. */
export function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
  zeroAt = -90,
) {
  const start = polar(cx, cy, r, endAngle, zeroAt);
  const end = polar(cx, cy, r, startAngle, zeroAt);
  const delta = (((endAngle - startAngle) % 360) + 360) % 360;
  const largeArc = delta > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export type Tick = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  major: boolean;
  label?: string;
  lx?: number;
  ly?: number;
};

export function buildTicks(opts: {
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  sweep: number;
  count: number;
  majorEvery: number;
  zeroAt?: number;
  labelMin?: number;
  labelMax?: number;
  labelPrecision?: number;
  labelR?: number;
  /** Label every Nth major tick (1 = all majors). Use 2–3 on small faces. */
  labelEveryMajors?: number;
}): Tick[] {
  const {
    cx,
    cy,
    r,
    startAngle,
    sweep,
    count,
    majorEvery,
    zeroAt = -90,
    labelMin,
    labelMax,
    labelPrecision = 0,
    labelR,
    labelEveryMajors = 1,
  } = opts;
  const items: Tick[] = [];
  for (let i = 0; i <= count; i++) {
    const major = i % majorEvery === 0;
    const a = startAngle + (sweep * i) / count;
    const outer = polar(cx, cy, r + (major ? 4.5 : 2.5), a, zeroAt);
    const inner = polar(cx, cy, r - (major ? 6 : 2.5), a, zeroAt);
    const tick: Tick = {
      x1: inner.x,
      y1: inner.y,
      x2: outer.x,
      y2: outer.y,
      major,
    };
    if (major && labelMin != null && labelMax != null && labelR) {
      const majorIndex = i / majorEvery;
      const labelThis =
        majorIndex % labelEveryMajors === 0 || i === 0 || i === count;
      if (labelThis) {
        const t = i / count;
        const value = labelMin + (labelMax - labelMin) * t;
        const lp = polar(cx, cy, labelR, a, zeroAt);
        tick.label = value.toFixed(labelPrecision);
        tick.lx = lp.x;
        tick.ly = lp.y;
      }
    }
    items.push(tick);
  }
  return items;
}
