import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';

test('gold logo is outlined svg with the brand gradient', async () => {
  const svg = await renderFile('snippets/regnum-logo.liquid', { variant: 'gold' });
  assert.match(svg, /<svg[^>]*role="img"[^>]*aria-label="REGNUM"/);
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
