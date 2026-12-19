import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';

const sec = (settings, blocks = []) => ({
  section: {
    id: 'sec1',
    settings: { color_scheme: 'scheme-2', ...settings },
    blocks: blocks.map((b, i) => ({ id: `b${i}`, shopify_attributes: '', ...b })),
  },
});

const WIDTHS = [
  ['3mm', 'Subtle'],
  ['4mm', 'Classic'],
  ['5mm', 'Signature'],
  ['6mm', 'Statement'],
];
const widthBlocks = () =>
  WIDTHS.map(([w, name]) => ({
    type: 'width',
    settings: { width_label: w, name, image: null, fallback_image: `regnum-width-${w}.jpg` },
  }));

const lengthBlocks = (inches) =>
  inches.map((n) => ({ type: 'length', settings: { inches: n, label: `Label ${n}` } }));

test('hero uses the bundled image when none is picked', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ image: null, fallback_image: 'regnum-hero.jpg', heading: 'Wear Your Reign.' }));
  assert.ok(html.includes('/assets/regnum-hero.jpg'));
  assert.ok(html.includes('Wear Your Reign.'));
  assert.ok(!html.includes('placeholder'));
  assert.ok(html.includes('color-scheme-2'));
});

test('hero prefers the picked image', async () => {
  const html = await renderFile(
    'sections/regnum-hero.liquid',
    sec({ image: { src: 'https://cdn/x.jpg', alt: 'x', width: 1000, height: 1000 }, fallback_image: 'regnum-hero.jpg' }),
  );
  assert.ok(html.includes('https://cdn/x.jpg'));
  assert.ok(!html.includes('/assets/regnum-hero.jpg'));
});

test('hero buttons render only when labelled', async () => {
  const html = await renderFile(
    'sections/regnum-hero.liquid',
    sec({ fallback_image: 'regnum-hero.jpg', button_label_1: 'Shop the collection', button_link_1: '/collections/all', button_label_2: '', button_link_2: '/pages/size-guide' }),
  );
  assert.ok(html.includes('href="/collections/all"'));
  assert.ok(!html.includes('/pages/size-guide'));
});

test('width tiles render name, label and fallback per block', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'Choose Your Presence' }, widthBlocks()));
  for (const s of ['3mm', 'Subtle', '6mm', 'Statement', '/assets/regnum-width-3mm.jpg', 'Choose Your Presence']) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(!html.includes('placeholder'));
});

test('width tile fallback images are 2:1 strips', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'Choose Your Presence' }, widthBlocks()));
  assert.match(html, /regnum-width-3mm\.jpg"[^>]*width="600"[^>]*height="300"/);
});

test('length guide draws one arc per length', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'Find Your Length' }, lengthBlocks([16, 18, 20, 22, 24])));
  assert.equal((html.match(/class="regnum-arc"/g) || []).length, 5);
  assert.ok(html.includes('data-length="24"'));
  assert.ok(html.includes('24&quot;') || html.includes('24"'));
  assert.ok(html.includes('Label 24'));
});

test('length guide arcs sit lower as inches grow', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'Find Your Length' }, lengthBlocks([16, 24])));
  const depth = (n) => {
    const d = html.match(new RegExp(`<path class="regnum-arc" data-length="${n}" d="([^"]+)"`))[1];
    return Math.max(...d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
  };
  assert.ok(depth(24) > depth(16));
});

test('craft lists features and falls back', async () => {
  const html = await renderFile(
    'sections/regnum-craft.liquid',
    sec({ heading: 'Set to catch every light.', image: null, fallback_image: 'regnum-craft.jpg' }, [{ type: 'feature', settings: { text: 'Prong-set stones' } }]),
  );
  assert.ok(html.includes('Prong-set stones'));
  assert.ok(html.includes('/assets/regnum-craft.jpg'));
});

test('each section schema parses and has a preset', () => {
  for (const name of ['regnum-hero', 'regnum-width-tiles', 'regnum-craft', 'regnum-length-guide']) {
    const src = read(`sections/${name}.liquid`);
    const schema = JSON.parse(src.split('{% schema %}')[1].split('{% endschema %}')[0]);
    assert.ok(schema.presets?.length >= 1, name);
    assert.ok(schema.settings.some((s) => s.id === 'color_scheme'), `${name} color_scheme`);
  }
});
