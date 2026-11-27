// Shared runtime for every sketch: one p5 instance per figure, sized to its stage,
// devicePixelRatio-aware (capped), sleeping when idle or offscreen.

export type P5Ctor = new (sketch: (p: any) => void, node?: HTMLElement) => any;

export interface Pointer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  inside: boolean;
  down: boolean;
  last: number;
}

export interface Colors {
  paper: string;
  ink: string;
  inkRGB: [number, number, number];
  paperRGB: [number, number, number];
}

export interface Api<O = Record<string, unknown>> {
  p: any;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  colors: Colors;
  ptr: Pointer;
  opts: O;
  stage: HTMLElement;
  /** Ask for frames again after the sketch went to sleep. */
  wake(): void;
  /** Frames since the last init. */
  frame: number;
}

export interface Spec<O> {
  /** Upper bound for devicePixelRatio. Heavy sketches use less. */
  dprCap?: number;
  /** Build state for the current size and colours, and draw the first frame. */
  init(api: Api<O>): void;
  /** Draw one frame. Return false to go to sleep until wake(). */
  frame(api: Api<O>): boolean | void;
  /** A tap or click: pointer went down and up within 6px and 350ms, with no scroll in between. */
  tap?(api: Api<O>): void;
  /** Named actions from caption controls, e.g. "reset", optionally with a value. */
  action?(api: Api<O>, name: string, value?: string): void;
  /**
   * Touch screens have no hover. A tap on a sketch that responds to the pointer's
   * position keeps the pointer "inside" at the tap point for this many ms, then
   * lets it go, so a tap moves the light (or drops a bump) for a while. 0 = off.
   */
  touchHold?: number;
  /** Wake the sketch whenever the pointer moves over it (default true). */
  wakeOnMove?: boolean;
  /** Also wake on page scroll (for scroll-linked sketches). */
  wakeOnScroll?: boolean;
}

export interface Controller {
  setActive(on: boolean): void;
  resize(): void;
  retheme(): void;
  action(name: string, value?: string): void;
  destroy(): void;
  stats(): string;
}

const hexToRGB = (c: string): [number, number, number] => {
  const m = c.trim().replace('#', '');
  const v = m.length === 3 ? m.split('').map((x) => x + x).join('') : m;
  const n = parseInt(v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function readColors(el: Element): Colors {
  const cs = getComputedStyle(el);
  const paper = cs.getPropertyValue('--paper').trim() || '#f1f1ef';
  const ink = cs.getPropertyValue('--ink').trim() || '#141617';
  return { paper, ink, paperRGB: hexToRGB(paper), inkRGB: hexToRGB(ink) };
}

export function rgba(c: [number, number, number], a: number) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function trackPointer(el: HTMLElement, onMove: () => void, onTap: () => void, hold = 0): Pointer {
  const ptr: Pointer = { x: -9999, y: -9999, vx: 0, vy: 0, inside: false, down: false, last: 0 };
  const at = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (ptr.inside) {
      ptr.vx = ptr.vx * 0.6 + (x - ptr.x) * 0.4;
      ptr.vy = ptr.vy * 0.6 + (y - ptr.y) * 0.4;
    }
    ptr.x = x;
    ptr.y = y;
    ptr.inside = true;
    ptr.last = performance.now();
  };
  // A tap is down + up close together in space and time. On touch screens
  // pointerdown also starts every scroll gesture, which then fires pointercancel,
  // so acting on pointerdown would seed walls while someone scrolls past.
  let downX = 0, downY = 0, downT = 0, armed = false, held = 0;
  const release = () => { held = 0; ptr.inside = false; ptr.vx = ptr.vy = 0; onMove(); };
  const opt = { passive: true } as const;
  el.addEventListener('pointermove', (e) => {
    at(e);
    if (armed && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) armed = false;
    onMove();
  }, opt);
  el.addEventListener('pointerdown', (e) => {
    clearTimeout(held);
    held = 0;
    at(e);
    ptr.down = true;
    downX = e.clientX; downY = e.clientY; downT = performance.now(); armed = true;
    onMove();
  }, opt);
  el.addEventListener('pointerup', (e) => {
    ptr.down = false;
    const tapped = armed && performance.now() - downT < 350 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6;
    if (tapped) {
      at(e);
      ptr.vx = ptr.vy = 0;
      onTap();
    }
    armed = false;
    if (e.pointerType !== 'touch') return;
    // touch has no hover: a tap holds the pointer where it landed for a while;
    // anything else lets the sketch settle once the finger lifts
    if (tapped && hold > 0) { held = window.setTimeout(release, hold); onMove(); }
    else release();
  }, opt);
  const leave = () => {
    // a touch pointer "leaves" right after pointerup; keep a held tap
    if (held) return;
    armed = false; ptr.inside = false; ptr.down = false; ptr.vx = ptr.vy = 0; onMove();
  };
  el.addEventListener('pointerleave', leave, opt);
  el.addEventListener('pointercancel', leave, opt);
  return ptr;
}

export function mountSketch<O>(P5: P5Ctor, stage: HTMLElement, opts: O & { label?: string }, spec: Spec<O>): Promise<Controller> {
  return new Promise((resolve, reject) => {
    let active = false;
    let running = false;
    let api: Api<O>;
    let inst: any;

    const size = () => ({
      w: Math.max(1, Math.round(stage.clientWidth)),
      h: Math.max(1, Math.round(stage.clientHeight)),
    });

    const wake = () => {
      if (!inst || !active || running) return;
      running = true;
      inst.loop();
    };
    const sleep = () => {
      running = false;
      inst?.noLoop();
    };

    const ptr = trackPointer(
      stage,
      () => { if (spec.wakeOnMove !== false) wake(); },
      () => { if (api) { spec.tap?.(api); wake(); } },
      spec.touchHold ?? 0,
    );

    const onScroll = () => wake();
    if (spec.wakeOnScroll) window.addEventListener('scroll', onScroll, { passive: true });

    const build = () => {
      const { w, h } = size();
      api.w = w;
      api.h = h;
      api.frame = 0;
      api.colors = readColors(stage);
      api.ctx = inst.drawingContext;
      spec.init(api);
    };

    try {
      inst = new P5((p: any) => {
        p.setup = () => {
          try {
            setup(p);
          } catch (err) {
            reject(err);
          }
        };
        const setup = (p: any) => {
          const dpr = Math.min(window.devicePixelRatio || 1, spec.dprCap ?? 2);
          p.pixelDensity(dpr);
          const { w, h } = size();
          p.createCanvas(w, h);
          const c: HTMLCanvasElement = p.canvas;
          c.classList.add('sketch-canvas');
          c.setAttribute('role', 'img');
          if (opts.label) c.setAttribute('aria-label', opts.label);
          c.removeAttribute('tabindex');
          // p5 2.x gives every canvas id="defaultCanvas0"; ids must be unique per page
          c.removeAttribute('id');
          api = {
            p, ctx: p.drawingContext, w, h, dpr, ptr, opts, stage, wake,
            colors: readColors(stage), frame: 0,
          };
          build();
          p.noLoop();
          resolve(controller);
        };
        p.draw = () => {
          if (!api || !running) return;
          const keep = spec.frame(api);
          api.frame++;
          if (keep === false) sleep();
        };
      }, stage);
    } catch (err) {
      reject(err);
      return;
    }

    const controller: Controller = {
      setActive(on) {
        active = on;
        if (on) wake();
        else sleep();
      },
      resize() {
        if (!api) return;
        const { w, h } = size();
        if (w === api.w && h === api.h) return;
        inst.resizeCanvas(w, h);
        build();
        wake();
      },
      retheme() {
        if (!api) return;
        build();
        wake();
      },
      action(name, value) {
        if (!api) return;
        spec.action?.(api, name, value);
        wake();
      },
      stats() {
        return `active=${active} running=${running} frame=${api?.frame} looping=${inst?.isLooping?.()}`;
      },
      destroy() {
        window.removeEventListener('scroll', onScroll);
        inst?.remove();
      },
    };
  });
}
