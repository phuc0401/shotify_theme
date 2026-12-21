import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';

test('gold logo is outlined svg with the brand gradient', async () => {
  const svg = await renderFile('snippets/regnum-logo.liquid', { variant: 'gold' });
  assert.match(svg, /<svg[^>]*role="img"[^>]*aria-label="REXHELM"/);
  for (const c of ['#F7E7A9', '#D9B44A', '#A97E22', '#E9CB72']) assert.ok(svg.includes(c), c);
  assert.ok(!/<text/i.test(svg), 'text must be outlined');
});

test('ink logo uses #111111 and no gradient', async () => {
  const svg = await renderFile('snippets/regnum-logo.liquid', { variant: 'ink' });
  assert.ok(svg.includes('#111111'));
  assert.ok(!svg.includes('linearGradient'));
});

test('gradient id is unique per logo_id', async () => {
  const a = await renderFile('snippets/regnum-logo.liquid', { variant: 'gold' });
  const b = await renderFile('snippets/regnum-logo.liquid', { variant: 'gold', logo_id: 'drawer' });
  const id = (s) => s.match(/<linearGradient[^>]*id="([^"]+)"/)[1];
  assert.notEqual(id(a), id(b));
  assert.ok(b.includes(`url(#${id(b)})`));
});

test('header falls back to the logo snippet, not the shop name', () => {
  const h = read('sections/header.liquid');
  assert.equal((h.match(/render 'regnum-logo'/g) || []).length, 2);
  assert.ok(!h.includes('<span class="h2">{{ shop.name }}</span>'));
});

const paths = (s) => (s.match(/<path /g) || []).length;

test('tagline: false drops the tagline and crops the viewBox', async () => {
  for (const variant of ['gold', 'ink']) {
    const full = await renderFile('snippets/regnum-logo.liquid', { variant });
    const bare = await renderFile('snippets/regnum-logo.liquid', { variant, tagline: false });
    assert.match(full, /viewBox="36 2 448 218"/, variant);
    assert.match(bare, /viewBox="36 2 448 192"/, variant);
    assert.equal(paths(bare), paths(full) - 1, variant);
  }
  const gold = await renderFile('snippets/regnum-logo.liquid', { variant: 'gold', tagline: false });
  assert.ok(!gold.includes('#BFA35A'), 'gold tagline colour gone');
});

test('header renders the logo without its tagline', () => {
  const h = read('sections/header.liquid');
  assert.equal((h.match(/render 'regnum-logo', variant: 'gold', tagline: false/g) || []).length, 2);
});

test('logo snippet names no private folder', () => {
  const s = read('snippets/regnum-logo.liquid');
  assert.ok(!/REGNUM_docs|scripts\//.test(s));
});

// The name is the only outline painted with the "-name" gradient.
const namePath = (svg) => svg.match(/<path d="([^"]+)" fill="url\(#[^"]*-name\)"/)[1];

// Horizontal and vertical extent of an outline made of absolute M L H V Q Z commands.
function extent(d) {
  const xs = [];
  const ys = [];
  for (const [, cmd, args] of d.matchAll(/([MLHVQ])([^MLHVQZ]*)/g)) {
    const n = args.trim().split(/[ ,]+/).map(Number);
    if (cmd === 'H') xs.push(...n);
    else if (cmd === 'V') ys.push(...n);
    else n.forEach((v, i) => (i % 2 ? ys : xs).push(v));
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

// The font draws a letter as several overlapping pieces; pieces that share a column are one letter.
function letterCount(d) {
  const spans = d.split(/(?=M)/).map(extent).sort((a, b) => a.left - b.left);
  let count = 0;
  let reach = -Infinity;
  for (const { left, right } of spans) {
    if (left > reach) count += 1;
    reach = Math.max(reach, right);
  }
  return count;
}

test('logo spells REXHELM in the box of the approved lettering', async () => {
  const d = namePath(await renderFile('snippets/regnum-logo.liquid', { variant: 'gold' }));
  assert.equal(letterCount(d), 'REXHELM'.length);
  // The box the approved lettering filled before the shop was renamed.
  const box = { left: 68.6, right: 454.5, top: 116, bottom: 163 };
  const e = extent(d);
  for (const side of Object.keys(box)) assert.ok(Math.abs(e[side] - box[side]) < 0.3, `${side} ${e[side]}`);
});

test('crown and rules are the approved artwork', async () => {
  for (const variant of ['gold', 'ink']) {
    const svg = await renderFile('snippets/regnum-logo.liquid', { variant });
    assert.ok(svg.includes('<path d="M230 56 L230 24 L245 40 L260 10 L275 40 L290 24 L290 56 Z"'), variant);
    assert.ok(svg.includes('<path d="M260 44 L264 50 L260 56 L256 50 Z"'), variant);
    for (const y of ['89.5', '187.5']) assert.ok(svg.includes(`<rect x="40" y="${y}" width="440" height="1"`), variant);
  }
});
