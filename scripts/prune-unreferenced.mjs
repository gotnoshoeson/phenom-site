// Postbuild: astro:assets copies every imported master image into dist/_astro,
// even when pages only use the AVIF/WebP variants. Delete any _astro image that no
// html, css, js, xml or manifest file in dist references, so the masters never deploy.
import { readdir, readFile, stat, unlink } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.xml', '.json', '.webmanifest', '.txt']);
const IMG = new Set(['.png', '.jpg', '.jpeg']);

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

const files = await walk(DIST);
let corpus = '';
for (const f of files) if (TEXT.has(extname(f))) corpus += await readFile(f, 'utf8');
let removed = 0;
let bytes = 0;
for (const f of files) {
  if (!f.includes('/_astro/') || !IMG.has(extname(f))) continue;
  if (corpus.includes(basename(f))) continue;
  bytes += (await stat(f)).size;
  await unlink(f);
  removed++;
}
console.log(`[prune] removed ${removed} unreferenced images (${(bytes / 1048576).toFixed(1)} MB)`);
