// Letters (or simple building forms) as data: draw them to an offscreen
// p5.Graphics, then read its pixels into a 0/1 grid the processes can run over.

export interface Mask {
  /** grid width/height in cells */
  w: number;
  h: number;
  /** CSS px per cell */
  cell: number;
  data: Uint8Array;
  /** the drawn shapes (ink on transparent) at `scale` px per CSS px, for compositing */
  canvas: HTMLCanvasElement;
  scale: number;
  /** spawn list: indices of inside cells */
  inside: Uint32Array;
  /** remove the offscreen graphics from the DOM */
  release(): void;
}

export type Shape =
  | {
      kind: 'word';
      lines: string[];
      size?: number;
      track?: number;
      weight?: number;
      offsetY?: number;
      /** shift the letters left (negative) or right, as a share of the width */
      offsetX?: number;
      /** share of the width the longest line may fill (default 0.84) */
      fitW?: number;
      /** share of the height the block may fill (default 0.5 for one line, 0.7 for two) */
      fitH?: number;
      /** space between lines, as a share of the type size (default 0.3) */
      gap?: number;
    }
  | { kind: 'paths'; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void };

export const FONT_FAMILY = '"Montserrat", "Arial Black", sans-serif';

export async function fontsReady() {
  try {
    await document.fonts.load(`900 64px ${FONT_FAMILY.split(',')[0]}`);
  } catch {
    /* fall back to whatever is available */
  }
}

/** Lay out one or more lines of the wordmark the way common.py does: per-letter advance plus tracking, centred. */
export function drawWord(ctx: CanvasRenderingContext2D, w: number, h: number, s: Extract<Shape, { kind: 'word' }>) {
  const lines = s.lines;
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), '');
  // Fit: the 3600x1400 studies set 540px type with 64px tracking.
  let size = s.size ?? 0;
  const trackRatio = (s.track ?? 64) / 540;
  ctx.font = `${s.weight ?? 900} 100px ${FONT_FAMILY}`;
  const measure = (txt: string, sz: number) => {
    let t = 0;
    for (const ch of txt) t += (ctx.measureText(ch).width * sz) / 100;
    return t + trackRatio * sz * (txt.length - 1);
  };
  if (!size) {
    const byW = (w * (s.fitW ?? 0.84)) / (measure(longest, 100) / 100);
    const lh = 1.04;
    const L = lines.length;
    const byH = (h * (s.fitH ?? (L > 1 ? 0.7 : 0.5))) / (0.72 * L + (s.gap ?? 0.3) * (L - 1)) / lh;
    size = Math.min(byW, byH);
  }
  ctx.font = `${s.weight ?? 900} ${size}px ${FONT_FAMILY}`;
  const m = ctx.measureText('H');
  const capH = m.actualBoundingBoxAscent || size * 0.7;
  const gap = size * (s.gap ?? 0.3);
  const blockH = lines.length * capH + (lines.length - 1) * gap;
  let y = (h - blockH) / 2 + capH + (s.offsetY ?? 0) * h;
  ctx.textBaseline = 'alphabetic';
  for (const line of lines) {
    // ctx.font is now set at `size`, so measure at 100 and scale
    let total = 0;
    for (const ch of line) total += ctx.measureText(ch).width;
    total += trackRatio * size * (line.length - 1);
    let x = (w - total) / 2 + (s.offsetX ?? 0) * w;
    for (const ch of line) {
      ctx.fillText(ch, x, y);
      x += ctx.measureText(ch).width + trackRatio * size;
    }
    y += capH + gap;
  }
}

/**
 * Build a mask. `cell` is CSS px per grid cell (2 = half resolution grid);
 * `scale` is the resolution of the kept canvas (use dpr for crisp compositing).
 */
export function makeMask(p: any, w: number, h: number, shape: Shape, cell = 1, scale = 1): Mask {
  const gw = Math.max(1, Math.round(w / cell));
  const gh = Math.max(1, Math.round(h / cell));

  // 1) the kept canvas, at display resolution
  const g = p.createGraphics(Math.round(w * scale), Math.round(h * scale));
  g.pixelDensity(1);
  g.elt?.removeAttribute('id');
  const gc: CanvasRenderingContext2D = g.drawingContext;
  gc.save();
  gc.scale(scale, scale);
  gc.fillStyle = '#000';
  gc.strokeStyle = '#000';
  if (shape.kind === 'word') drawWord(gc, w, h, shape);
  else shape.draw(gc, w, h);
  gc.restore();

  // 2) a small graphics at grid resolution, read back as pixels
  const s = p.createGraphics(gw, gh);
  s.pixelDensity(1);
  s.elt?.removeAttribute('id');
  const sc: CanvasRenderingContext2D = s.drawingContext;
  sc.drawImage(gc.canvas, 0, 0, gw, gh);
  s.loadPixels();
  const px: Uint8ClampedArray | number[] = s.pixels;
  const data = new Uint8Array(gw * gh);
  const ins: number[] = [];
  for (let i = 0; i < gw * gh; i++) {
    if (px[i * 4 + 3] > 127) {
      data[i] = 1;
      ins.push(i);
    }
  }
  s.remove();
  return {
    w: gw, h: gh, cell, data, canvas: gc.canvas, scale, inside: Uint32Array.from(ins),
    release: () => g.remove(),
  };
}

export const inMask = (m: Mask, x: number, y: number) => {
  const i = (x / m.cell) | 0;
  const j = (y / m.cell) | 0;
  if (i < 0 || j < 0 || i >= m.w || j >= m.h) return 0;
  return m.data[j * m.w + i];
};
