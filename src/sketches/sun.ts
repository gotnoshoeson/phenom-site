// 1b / 4c · Shadow and low sun. The forms themselves vanish into the light; only
// their cast shadows are drawn, hatched at 45 degrees, with a cross-hatched core
// close to each form (sciagraphy). The sun follows the pointer, or the page scroll
// walks it from morning to evening.
import { mountSketch, rgba, type P5Ctor, type Api } from './lib/core';
import { makeMask, drawWord, type Mask } from './lib/mask';

interface Opts {
  label?: string;
  /** 'plan' draws a small site plan; 'word' uses `lines` */
  subject?: 'plan' | 'word';
  lines?: string[];
  /** word mode on narrow stages (width / height under 1.7), e.g. ['PHE', 'NOM'] */
  linesNarrow?: string[];
  /**
   * word mode on tall stages (width / height under `tallBelow`: portrait phones). Set
   * it to switch the tall layout on; the other *Tall settings apply only then, and
   * fall back to *Narrow.
   */
  linesTall?: string[];
  /** the width / height below which a stage counts as tall (default 0.75) */
  tallBelow?: number;
  fitWTall?: number;
  fitHTall?: number;
  spacingTall?: number;
  shadowMaxTall?: number;
  driftAmpTall?: number;
  /** what moves the sun when the pointer is away: page scroll, a slow drift, or the solar controls */
  idle?: 'scroll' | 'drift' | 'solar';
  spacing?: number;
  /** cross-hatched core close to each form (4c). 1b has a single hatch. */
  core?: boolean;
  /** the core's length as a share of the long shadow's, so both grow and shrink together (default 0.45) */
  coreRatio?: number;
  /**
   * turn the hatch with the sun: at the resting direction (driftBase) the lines sit at
   * 45° as in the study, and they rotate by however far the sun swings from it. The
   * lines are then stroked each frame instead of filled from a 45° tile. Off: fixed 45°.
   */
  turnHatch?: boolean;
  /** solar mode: city name -> latitude in degrees north */
  cities?: Record<string, number>;
  /** word mode: share of the width / height the letters may fill */
  fitW?: number;
  fitH?: number;
  /** word mode on narrow stages (width / height under 1.7) */
  fitWNarrow?: number;
  fitHNarrow?: number;
  /** word mode: shift the letters up (negative) or down, as a share of the height */
  offsetY?: number;
  /** word mode: shift the letters left (negative) or right, as a share of the width; e.g. to leave room for long shadows */
  offsetX?: number;
  offsetXNarrow?: number;
  /** word mode: longest shadow as a share of one letter's cap height (default: 0.36 of the stage) */
  shadowMax?: number;
  /** narrow stages: hatch spacing and shadow length, scaled to the smaller letters */
  spacingNarrow?: number;
  shadowMaxNarrow?: number;
  /** drift mode: how far (radians) the sun swings either side of 45° (default 0.9) */
  driftAmp?: number;
  /** drift mode: the shadow direction the swing centres on, radians clockwise from east (default 45°); 4c's low sun is about 18° */
  driftBase?: number;
  /** narrow stages: a smaller swing, so the shadow keeps completing the letters */
  driftAmpNarrow?: number;
  /**
   * word mode: also draw the letters as a hairline outline at this share of ink,
   * under the shadow, so short words (the 404) always read. 0 = off (default).
   */
  ghost?: number;
}

/** Sun position for a latitude, a declination (season) and a solar hour. Degrees. */
export function sunPosition(latDeg: number, declDeg: number, hour: number) {
  const r = Math.PI / 180;
  const phi = latDeg * r, dec = declDeg * r, H = (hour - 12) * 15 * r;
  const E = -Math.cos(dec) * Math.sin(H);
  const N = Math.cos(phi) * Math.sin(dec) - Math.sin(phi) * Math.cos(dec) * Math.cos(H);
  const U = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H);
  return { E, N, U, az: (Math.atan2(E, N) / r + 360) % 360, alt: Math.asin(U) / r };
}

/** Sunrise and sunset in solar hours. */
export function dayLength(latDeg: number, declDeg: number) {
  const r = Math.PI / 180;
  const c = -Math.tan(latDeg * r) * Math.tan(declDeg * r);
  const H0 = Math.acos(Math.max(-1, Math.min(1, c))) / r / 15;
  return { rise: 12 - H0, set: 12 + H0 };
}

// Site plan in a 1000 x 640 design box: an existing house, an addition and an ADU, plus two trees.
const PLAN = {
  house: [[150, 190], [560, 190], [560, 400], [340, 400], [340, 520], [150, 520]],
  addition: [[560, 240], [690, 240], [690, 400], [560, 400]],
  adu: [[730, 120], [880, 120], [880, 270], [730, 270]],
  trees: [[815, 470, 46], [455, 108, 34], [660, 545, 28]],
};

function planFit(w: number, h: number) {
  const s = Math.min(w / 1000, h / 640);
  return { s, ox: (w - 1000 * s) / 2, oy: (h - 640 * s) / 2 };
}

function poly(ctx: CanvasRenderingContext2D, pts: number[][], f: { s: number; ox: number; oy: number }) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(f.ox + x * f.s, f.oy + y * f.s) : ctx.moveTo(f.ox + x * f.s, f.oy + y * f.s)));
  ctx.closePath();
}

function drawPlanSolids(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const f = planFit(w, h);
  for (const k of ['house', 'addition', 'adu'] as const) {
    poly(ctx, PLAN[k], f);
    ctx.fill();
  }
  for (const [x, y, r] of PLAN.trees) {
    ctx.beginPath();
    ctx.arc(f.ox + x * f.s, f.oy + y * f.s, r * f.s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function makeTile(ink: string, spacingPx: number, widthPx: number, dir: 1 | -1) {
  const t = Math.max(4, Math.round(spacingPx * Math.SQRT2));
  const c = document.createElement('canvas');
  c.width = c.height = t;
  const g = c.getContext('2d')!;
  g.strokeStyle = ink;
  g.lineWidth = widthPx;
  g.lineCap = 'square';
  g.beginPath();
  if (dir === 1) {
    // "\" lines, like hatch(45) in d4_round3
    g.moveTo(-1, -1); g.lineTo(t + 1, t + 1);
    g.moveTo(t - 1, -1); g.lineTo(t + 1, 1);
    g.moveTo(-1, t - 1); g.lineTo(1, t + 1);
  } else {
    g.moveTo(-1, t + 1); g.lineTo(t + 1, -1);
    g.moveTo(-1, 1); g.lineTo(1, -1);
    g.moveTo(t - 1, t + 1); g.lineTo(t + 1, t - 1);
  }
  g.stroke();
  return c;
}

export function mount(P5: P5Ctor, stage: HTMLElement, opts: Opts) {
  let mask: Mask | null = null;
  // A, B: shadow masks at CSS resolution (cheap to sweep); HB, OUT: hatch at device resolution
  let A: HTMLCanvasElement, B: HTMLCanvasElement, HB: HTMLCanvasElement, OUT: HTMLCanvasElement;
  /** word mode: the letters as a faint hairline outline, or null */
  let GHOST: HTMLCanvasElement | null = null;
  // HARD: the forms with a 0/255 edge (what casts); CUT: the same, grown by 1px (what is
  // removed afterwards). An anti-aliased edge would leave partial alpha along every lit
  // side of a form, which the hatch then turns into a dotted outline.
  let HARD: HTMLCanvasElement, CUT: HTMLCanvasElement;
  let since = 0;
  /** the solar readout in parts (city · time · sun); each part never breaks inside */
  let solarText: string[] = [];
  const show = (parts: string[]) => {
    if (!readout) return;
    const key = parts.join('|');
    if (readout.dataset.k === key) return;
    readout.dataset.k = key;
    // a plain space between the parts is the only place a line may break
    const nodes: Node[] = [];
    parts.forEach((t, i) => {
      if (i) nodes.push(document.createTextNode(' '));
      const s = document.createElement('span');
      s.className = 'ro';
      s.textContent = i ? `· ${t}` : t;
      nodes.push(s);
    });
    readout.replaceChildren(...nodes);
  };
  let hatchA: CanvasPattern | null, hatchB: CanvasPattern | null;
  /** turnHatch: line spacing and width in device px, and the ink */
  let hatchSp = 6, hatchW = 1, hatchInk = '#000';
  let ang = 0, len = 0, tAng = 0, tLen = 0;
  let first = true;
  /** cap height of the set letters in CSS px (word mode) */
  let capH = 0;
  const readout = stage.closest('figure')?.querySelector<HTMLElement>('[data-readout]') ?? null;
  const subject = opts.subject ?? 'plan';

  /** 'tall' (only with linesTall), 'narrow' (width / height under 1.7) or 'wide' */
  const layout = (w: number, h: number) =>
    opts.linesTall && w / h < (opts.tallBelow ?? 0.75) ? 'tall' : w / h < 1.7 ? 'narrow' : 'wide';
  /** the setting for this stage's layout: tall falls back to narrow, narrow to the base value */
  function pick<T>(w: number, h: number, base: T | undefined, narrow: T | undefined, tall?: T): T | undefined {
    const l = layout(w, h);
    if (l === 'tall' && tall !== undefined) return tall;
    if (l !== 'wide' && narrow !== undefined) return narrow;
    return base;
  }

  const mk = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  /** Union of the mask swept along (dx,dy) for 0..L css px, by doubling shifts (log2 passes). */
  function sweep(dst: HTMLCanvasElement, L: number, dx: number, dy: number, sc: number) {
    let src = A, tmp = B;
    const sctx = src.getContext('2d')!;
    sctx.globalCompositeOperation = 'copy';
    sctx.drawImage(HARD, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    let c = 0;
    const step = 1;
    while (c < L) {
      const s = Math.min(c + step, L - c);
      const t = tmp.getContext('2d')!;
      t.globalCompositeOperation = 'copy';
      t.drawImage(src, 0, 0);
      t.globalCompositeOperation = 'source-over';
      t.drawImage(src, Math.round(dx * s * sc), Math.round(dy * s * sc));
      [src, tmp] = [tmp, src];
      c += s;
    }
    const d = dst.getContext('2d')!;
    d.globalCompositeOperation = 'copy';
    d.drawImage(src, 0, 0);
    // the forms themselves vanish into the light
    d.globalCompositeOperation = 'destination-out';
    d.drawImage(CUT, 0, 0);
    d.globalCompositeOperation = 'source-over';
  }

  /**
   * Fill the swept mask in B with a hatch at device resolution and add it to OUT: a
   * fixed 45° tile (a pattern), or parallel lines stroked at `hatch` radians.
   */
  function hatchInto(hatch: CanvasPattern | null | number) {
    const h = HB.getContext('2d')!;
    h.globalCompositeOperation = 'copy';
    h.imageSmoothingEnabled = true;
    h.drawImage(B, 0, 0, HB.width, HB.height);
    h.globalCompositeOperation = 'source-in';
    if (typeof hatch === 'number') {
      // lines across the whole canvas, through its centre, so they turn about it
      const W = HB.width, H = HB.height;
      const R = Math.hypot(W, H) / 2 + hatchSp;
      const ux = Math.cos(hatch), uy = Math.sin(hatch);
      const n = Math.ceil(R / hatchSp);
      h.beginPath();
      for (let k = -n; k <= n; k++) {
        const ox = W / 2 - uy * k * hatchSp, oy = H / 2 + ux * k * hatchSp;
        h.moveTo(ox - ux * R, oy - uy * R);
        h.lineTo(ox + ux * R, oy + uy * R);
      }
      h.strokeStyle = hatchInk;
      h.lineWidth = hatchW;
      h.stroke();
    } else {
      h.fillStyle = hatch!;
      h.fillRect(0, 0, HB.width, HB.height);
    }
    h.globalCompositeOperation = 'source-over';
    OUT.getContext('2d')!.drawImage(HB, 0, 0);
  }

  function render(a: Api<Opts>) {
    const { ctx, w, h } = a;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const o = OUT.getContext('2d')!;
    o.clearRect(0, 0, OUT.width, OUT.height);

    // turnHatch: how far the sun has swung from its resting direction
    const turn = opts.turnHatch ? ang - (opts.driftBase ?? Math.PI / 4) : 0;
    if (len > 0.5) {
      // long shadow, hatched "\" (45°, turned with the sun if turnHatch)
      sweep(B, len, dx, dy, 1);
      hatchInto(opts.turnHatch ? Math.PI / 4 + turn : hatchA);
      // core close to each form, cross-hatched "/" (4c only); a share of the long
      // shadow, so a lower sun stretches both
      if (opts.core !== false) {
        const core = len * (opts.coreRatio ?? 0.45);
        sweep(B, core, dx, dy, 1);
        hatchInto(opts.turnHatch ? -Math.PI / 4 + turn : hatchB);
      }
    }

    ctx.fillStyle = a.colors.paper;
    ctx.fillRect(0, 0, w, h);
    if (GHOST) ctx.drawImage(GHOST, 0, 0, w, h);
    ctx.drawImage(OUT, 0, 0, w, h);
    if (subject === 'plan') overlay(a);

    if (readout) {
      // shadow bearing in compass degrees (north = up)
      const bearing = Math.round(((ang * 180) / Math.PI + 90 + 360) % 360);
      show(solarText.length ? solarText : [`shadow bearing ${String(bearing).padStart(3, '0')}°`]);
    }
  }

  function overlay(a: Api<Opts>) {
    const { ctx, w, h } = a;
    const f = planFit(w, h);
    const ink = a.colors.ink;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    // property line
    ctx.setLineDash([8 * f.s + 2, 4 * f.s + 2, 1, 4 * f.s + 2]);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(f.ox + 60 * f.s, f.oy + 40 * f.s, 880 * f.s, 560 * f.s);
    ctx.setLineDash([]);
    // existing house: hairline; new work: heavier
    ctx.lineWidth = 1;
    poly(ctx, PLAN.house, f);
    ctx.stroke();
    ctx.lineWidth = 2;
    poly(ctx, PLAN.addition, f);
    ctx.stroke();
    poly(ctx, PLAN.adu, f);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    for (const [x, y, r] of PLAN.trees) {
      ctx.beginPath();
      ctx.arc(f.ox + x * f.s, f.oy + y * f.s, r * f.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(f.ox + x * f.s, f.oy + y * f.s, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // labels
    const fs = Math.max(8, Math.round(11 * Math.min(1.2, f.s * 1.3)));
    ctx.font = `500 ${fs}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = (t: string, x: number, y: number) => ctx.fillText(t, f.ox + x * f.s, f.oy + y * f.s);
    /** the full name if it fits inside the form (bounding width in plan units), else the short one */
    const fitLabel = (full: string, short: string, x: number, y: number, boxW: number) =>
      label(ctx.measureText(full).width > boxW * f.s - 6 ? short : full, x, y);
    fitLabel('EXISTING HOUSE', 'HOUSE', 345, 295, 410);
    fitLabel('ADDITION', 'ADD.', 625, 320, 130);
    fitLabel('ADU', 'ADU', 805, 195, 150);
    // north arrow
    const nx = f.ox + 905 * f.s;
    const ny = f.oy + 560 * f.s;
    ctx.beginPath();
    ctx.moveTo(nx, ny - 26 * f.s);
    ctx.lineTo(nx - 7 * f.s, ny);
    ctx.lineTo(nx, ny - 6 * f.s);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(nx, ny - 26 * f.s);
    ctx.lineTo(nx + 7 * f.s, ny);
    ctx.lineTo(nx, ny - 6 * f.s);
    ctx.stroke();
    label('N', 905, 522);
    ctx.restore();
  }

  // ---- solar mode: the controls in the caption set city, season and hour
  const fig = stage.closest('figure');
  const ctl = {
    city: fig?.querySelector<HTMLSelectElement>('[data-solar="city"]') ?? null,
    hour: fig?.querySelector<HTMLInputElement>('[data-solar="hour"]') ?? null,
    hourOut: fig?.querySelector<HTMLElement>('[data-solar="hour-out"]') ?? null,
    seasons: [...(fig?.querySelectorAll<HTMLInputElement>('[data-solar="season"]') ?? [])],
  };
  const fmt = (hr: number) => {
    const m = Math.round(hr * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  function solar(a: Api<Opts>, Lmax: number) {
    const cities = opts.cities ?? {};
    const name = ctl.city?.value ?? Object.keys(cities)[0] ?? '';
    const lat = cities[name] ?? 33.5;
    const season = ctl.seasons.find((x) => x.checked)?.value ?? 'jun';
    const decl = season === 'jun' ? 23.44 : season === 'dec' ? -23.44 : 0;
    const { rise, set } = dayLength(lat, decl);
    // the slider runs from just after sunrise to just before sunset, in solar time
    const u = Number(ctl.hour?.value ?? 30) / 100;
    const hour = rise + 0.35 + (set - rise - 0.7) * u;
    const sp = sunPosition(lat, decl, hour);
    const f = planFit(a.w, a.h);
    // a one-story form, about 12 ft, in the plan's scale
    const story = 80 * f.s;
    const alt = Math.max(1, sp.alt);
    tLen = Math.min(Lmax * 1.5, story / Math.tan((alt * Math.PI) / 180));
    tAng = Math.atan2(sp.N, -sp.E);
    const t = fmt(hour);
    if (ctl.hourOut) ctl.hourOut.textContent = t;
    ctl.hour?.setAttribute('aria-valuetext', `${t} solar time`);
    solarText = [`${name} ${lat.toFixed(2)}°N`, `${t} solar`, `sun az ${String(Math.round(sp.az)).padStart(3, '0')}° alt ${Math.round(sp.alt)}°`];
    show(solarText);
  }
  let solarWake: (() => void) | null = null;
  for (const el of [ctl.city, ctl.hour, ...ctl.seasons]) el?.addEventListener('input', () => solarWake?.());

  function target(a: Api<Opts>) {
    const { w, h, ptr } = a;
    const base = Math.min(w, h);
    // short shadows keep the letters legible: on the 404 the shadow is all there is
    const capped = subject === 'word' && opts.shadowMax && capH > 0;
    const sMax = pick(w, h, opts.shadowMax, opts.shadowMaxNarrow, opts.shadowMaxTall)!;
    const Lmax = capped ? capH * sMax : subject === 'plan' ? base * 0.42 : base * 0.36;
    const Lmin = capped ? Lmax * 0.35 : base * 0.04;
    if (ptr.inside && opts.idle !== 'solar') {
      // the sun is where the pointer is; shadows fall away from it
      const cx = w / 2, cy = h / 2;
      const vx = cx - ptr.x, vy = cy - ptr.y;
      tAng = Math.atan2(vy, vx);
      // a word with a set sun (the hero) keeps its shadows within the drift range, so
      // they never fall through what sits under the word; the pointer sets the length
      if (subject === 'word' && opts.driftBase !== undefined) {
        const amp = pick(w, h, opts.driftAmp, opts.driftAmpNarrow, opts.driftAmpTall) ?? 0.9;
        tAng = Math.min(opts.driftBase + amp, Math.max(opts.driftBase - amp, tAng));
      }
      const d = Math.min(1, Math.hypot(vx, vy) / (0.5 * Math.hypot(w, h)));
      tLen = Lmin + (Lmax - Lmin) * Math.pow(d, 1.2);
      return;
    }
    if (opts.idle === 'solar') {
      solar(a, Lmax);
      return;
    }
    if ((opts.idle ?? 'scroll') === 'drift') {
      const t = performance.now() / 9000;
      const amp = pick(w, h, opts.driftAmp, opts.driftAmpNarrow, opts.driftAmpTall) ?? 0.9;
      tAng = (opts.driftBase ?? Math.PI * 0.25) + Math.sin(t) * amp;
      tLen = Lmin + (Lmax - Lmin) * (0.55 + 0.35 * Math.sin(t * 0.7));
      return;
    }
    // scroll: morning (shadow to the west, long) -> noon (north, short) -> evening (east, long)
    const r = stage.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const t = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
    const deg = 195 + (345 - 195) * t;
    tAng = (deg * Math.PI) / 180;
    const k = Math.abs(t - 0.5) * 2;
    tLen = Lmin * 2 + (Lmax - Lmin * 2) * Math.pow(k, 1.4);
  }

  return mountSketch<Opts>(P5, stage, opts, {
    // phones: 1.5x is plenty for a fine hatch and saves a third of the pixels
    dprCap: window.innerWidth < 700 ? 1.5 : 2,
    // a tap sets the sun for 4 s (the solar study has its own controls)
    touchHold: opts.idle === 'solar' ? 0 : 4000,
    wakeOnScroll: (opts.idle ?? 'scroll') === 'scroll',
    wakeOnMove: opts.idle !== 'solar',
    init(a) {
      const { p, w, h, dpr } = a;
      mask?.release();
      const shape = subject === 'plan'
        ? ({ kind: 'paths', draw: drawPlanSolids } as const)
        : ({
            kind: 'word',
            lines: pick(w, h, opts.lines, opts.linesNarrow, opts.linesTall) ?? ['PHENOM'],
            fitW: pick(w, h, opts.fitW, opts.fitWNarrow, opts.fitWTall),
            fitH: pick(w, h, opts.fitH, opts.fitHNarrow, opts.fitHTall),
            offsetY: opts.offsetY,
            offsetX: pick(w, h, opts.offsetX, opts.offsetXNarrow),
          } as const);
      // the shadow is computed at CSS resolution and only the hatch is drawn at device resolution
      mask = makeMask(p, w, h, shape, 4, 1);
      if (subject === 'word') {
        let top = mask.h, bot = 0;
        for (let j = 0; j < mask.h; j++)
          for (let i = 0; i < mask.w; i++)
            if (mask.data[j * mask.w + i]) { if (j < top) top = j; if (j > bot) bot = j; break; }
        // one letter's cap height: the block, less the gaps between lines (drawWord
        // leaves 0.3 of the type size between lines; the cap height is about 0.7 of it)
        const L = shape.kind === 'word' ? shape.lines.length : 1;
        capH = (Math.max(0, bot - top) * mask.cell) / (L + ((L - 1) * 0.3) / 0.7);
        // tell a host element (e.g. the hero, for the label under the word) where the
        // lowest shadow can reach, in CSS px from the top of the stage
        const host = stage.closest<HTMLElement>('[data-word-host]');
        if (host && opts.shadowMax) {
          const sMax = pick(w, h, opts.shadowMax, opts.shadowMaxNarrow, opts.shadowMaxTall)!;
          const amp = pick(w, h, opts.driftAmp, opts.driftAmpNarrow, opts.driftAmpTall) ?? 0.9;
          const steep = Math.min(Math.PI / 2, (opts.driftBase ?? Math.PI * 0.25) + amp);
          const below = (bot + 1) * mask.cell + capH * sMax * Math.sin(steep);
          host.style.setProperty('--word-below', `${Math.round(below)}px`);
        }
      }
      A = mk(w, h);
      B = mk(w, h);
      HARD = mk(w, h);
      CUT = mk(w, h);
      {
        const hc = HARD.getContext('2d', { willReadFrequently: true })!;
        hc.drawImage(mask.canvas, 0, 0);
        const id = hc.getImageData(0, 0, w, h);
        const d = id.data;
        for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 127 ? 255 : 0;
        hc.putImageData(id, 0, 0);
        const cc = CUT.getContext('2d')!;
        for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cc.drawImage(HARD, ox, oy);
      }
      since = performance.now();
      GHOST = null;
      if (shape.kind === 'word' && opts.ghost) {
        // the letters as a hairline outline (strokeText in place of drawWord's fillText)
        GHOST = mk(Math.round(w * dpr), Math.round(h * dpr));
        const gc = GHOST.getContext('2d')!;
        gc.setTransform(dpr, 0, 0, dpr, 0, 0);
        gc.lineWidth = 0.5;
        gc.lineJoin = 'round';
        const ink = rgba(a.colors.inkRGB, opts.ghost);
        const proxy = new Proxy(gc, {
          get(t, k) {
            if (k === 'fillText') return (txt: string, x: number, y: number) => { t.strokeStyle = ink; t.strokeText(txt, x, y); };
            const v = (t as any)[k];
            return typeof v === 'function' ? v.bind(t) : v;
          },
          set(t, k, v) { (t as any)[k] = v; return true; },
        });
        drawWord(proxy, w, h, shape);
      }
      HB = mk(Math.round(w * dpr), Math.round(h * dpr));
      OUT = mk(Math.round(w * dpr), Math.round(h * dpr));
      const spacing = (pick(w, h, opts.spacing, opts.spacingNarrow, opts.spacingTall) ?? 6) * dpr;
      const hctx = HB.getContext('2d')!;
      hatchA = hctx.createPattern(makeTile(a.colors.ink, spacing, 0.9 * dpr, 1), 'repeat');
      hatchB = hctx.createPattern(makeTile(a.colors.ink, spacing, 0.9 * dpr, -1), 'repeat');
      hatchSp = spacing;
      hatchW = 0.9 * dpr;
      hatchInk = a.colors.ink;
      solarWake = a.wake;
      target(a);
      if (first) {
        ang = tAng;
        len = tLen;
        first = false;
      }
      render(a);
    },
    frame(a) {
      target(a);
      // ease on the circle
      const cx = Math.cos(ang) * 0.82 + Math.cos(tAng) * 0.18;
      const cy = Math.sin(ang) * 0.82 + Math.sin(tAng) * 0.18;
      const na = Math.atan2(cy, cx);
      const nl = len + (tLen - len) * 0.18;
      // below about 0.3° and half a pixel the change is invisible: skip the redraw
      const moved = Math.abs(na - ang) > 0.005 || Math.abs(nl - len) > 0.5;
      if (moved) {
        ang = na;
        len = nl;
        render(a);
      }
      // drift keeps the sun moving while someone is around; after about 20 s with no
      // pointer it rests, like every other sketch (moving over it wakes it again)
      const recent = performance.now() - Math.max(a.ptr.last, since) < 20000;
      return moved || (opts.idle === 'drift' && !document.hidden && recent);
    },
  });
}

