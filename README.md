# phenom.space

The website for **Phenom**, a residential design studio serving Dana Point, Laguna Beach, San Clemente, San Juan Capistrano, Laguna Niguel, Laguna Hills and Mission Viejo.

It's a single page for now: the PHENOM low-sun hero and an "Under construction" note. Built with Astro (static output) and p5.js 2.x.

© Phenom. All rights reserved. The code is public so the site can be hosted from it; that doesn't grant a licence to reuse it or the artwork.

## Run

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # static site in dist/, then scripts/prune-unreferenced.mjs
npm run preview    # serve dist/
```

Astro is pinned to 7.3.8 because the local Node (22.21) is below the floor for Astro 7.4 (22.23.4). After upgrading Node you can move to the latest Astro 7.

`npm run build` runs `astro build` and then `scripts/prune-unreferenced.mjs`. astro:assets copies every imported master PNG into `dist/_astro`, even though the pages only use the AVIF and WebP variants. The prune step deletes any `_astro` image that no HTML, CSS or JS file references, so the masters never deploy.

## Deploy

Every push to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`: `npm ci`, `npm run build`, then publish `dist/`. The custom domain (`phenom.space`) is set under the repo's Settings → Pages, so there's no `CNAME` file.

## Structure

```
src/
  data/site.ts          copy, the VideoAsk settings, the seven cities, nav links (start here)
  layouts/Base.astro    <head> (meta, Open Graph, JSON-LD ProfessionalService with the seven
                        cities as areaServed), fonts, nav, footer, scripts
  components/
    Nav.astro           the 5a Rings P mark and the theme toggle (no links while nav is empty)
    Footer.astro        the title block; `slim` (used now) is just the service area
    Sketch.astro        <figure> wrapper: live sketch, static fallback (+ phone fallback),
                        caption, hint, "static study" note, Play button
    SectionHead.astro   numbered sheet header with hairline (404)
    Ph.astro            inline placeholder marker
  pages/                index, 404
  scripts/
    sketches.ts         lazy loader: IntersectionObserver -> dynamic import of p5 + sketch
    theme.ts            light / dark toggle
    videoask.ts         opens VideoAsk over the page (see docs/videoask.md)
    reveal.ts           scroll reveals
  sketches/
    lib/p5.ts           p5 2.x assembled from its modules (no WebGL, type or FES)
    lib/core.ts         shared mount: sizing, DPR cap, sleep/wake, pointer tracking
    lib/mask.ts         letters -> offscreen p5.Graphics -> pixel mask
    sun.ts              1b / 4c: letters drawn only by their hatched cast shadows
  assets/
    marks/              the nav P (light, dark)
    fallbacks/          still renders matching each live sketch's framing (4c_sun_column.png is
                        the phone hero; it follows the hero's *Tall options, so re-render it
                        if those change)
  styles/global.css     tokens (light + dark), layout, sketch styles
public/                 favicons, og.jpg, robots.txt, site.webmanifest
scripts/                postbuild prune, review server, screenshot script
docs/videoask.md        switching on VideoAsk, the only intake
```

The images in `src/assets` and `public/` are rendered from Phenom's brand studies, which live elsewhere. They're committed here as finished files.

## Sketches

| Where | Study | Process | Interaction |
|---|---|---|---|
| Home hero | 4c Low sun | PHENOM drawn only by its hatched cast shadows; the letters themselves are left as light. A long shadow hatched one way, and a cross-hatched core next to each letter that is always 45% of the long shadow's length (`coreRatio`), so both grow and shrink together. One line on landscape and squarish screens; on portrait phones (stage width / height under 0.75) the letters stack one per line in a column (the `*Tall` options in `index.astro`) | the pointer moves the sun; a tap sets it for 4 s; otherwise it drifts slowly |
| 404 | 1b Shadow | "404" drawn only by its single-hatched shadow, with a faint outline of the numerals (`ghost`) so they read at any sun angle | the sun drifts; a tap sets it for 4 s; rests after about 20 s with no pointer |

Shadow edges: the forms are cast from a hard-edged (thresholded) mask and cut out with the same mask grown by 1px, so no partial alpha is left along lit edges for the hatch to turn into a dotted outline.

How they behave:

- p5 is only downloaded when the first sketch comes within 200px of the viewport. Each sketch is its own small chunk.
- Each sketch runs in instance mode on its own canvas, pauses when offscreen or when the tab is hidden, and goes to sleep when idle.
- Canvas resolution follows `devicePixelRatio`, capped at 2. Resizing rebuilds the masks after a short debounce.
- `prefers-reduced-motion: reduce`: p5 doesn't load and each figure keeps its static render, with an opt-in "Play study" button. Visitors without JavaScript, and any sketch that fails to load, also get the static render.
- The first sketch start waits for `requestIdleCallback` (at most 1.2 s), so the still render paints before p5 downloads. Montserrat 900 is preloaded, because the nav and every mask wait on it.
- Each canvas gets `role="img"` and an `aria-label`. Pointer listeners are passive and `touch-action: pan-y` is restored, so touch scrolling always works.
- Colours come from the CSS tokens (`--paper`, `--ink`), and sketches redraw when the theme changes.

## VideoAsk

VideoAsk is the only intake: the site never shows an email address, phone number or other direct contact. Paste the share link into `ph.videoAskUrl` in `src/data/site.ts`. Until then no VideoAsk code loads. See `docs/videoask.md`.

## Fonts

Self-hosted through `@fontsource` (latin subsets only): Montserrat 900 for the wordmark and sketch masks, Instrument Sans for body text, and IBM Plex Mono for labels. The site makes no Google Fonts requests.

## Review screenshots

Headless Firefox's `--screenshot` fires on the load event and never ticks `requestAnimationFrame`, so a plain screenshot only shows the static fallbacks. For review:

```sh
PUBLIC_REVIEW=1 npm run build                  # review diagnostics only exist in this build (and in dev)
python3 scripts/review_server.py 4399 5000 &   # serves dist/, adds /__review/<path>
scripts/shoot.sh live                          # / and /404.html at 1440 and 390 wide -> .review/
scripts/shoot.sh static /                      # the reduced-motion / fallback view
```

`/__review/<path>` wraps the page in an iframe and holds the wrapper's load event so the sketches have time to draw. The page gets `?review`, which mounts every sketch at once, swaps `requestAnimationFrame` for a timer, and prints mount status, errors and a horizontal-overflow check. `&theme=dark` forces dark mode and `&nosketch` shows the fallbacks. None of this ships in a normal `npm run build`. Rebuild without `PUBLIC_REVIEW` before deploying (CI never sets it). `.review/` is gitignored.
