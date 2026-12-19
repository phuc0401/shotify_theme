import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';
import { presetDawn } from './helpers/json.mjs';

test('color schemes match the palette', () => {
  const s = presetDawn().color_schemes;
  assert.deepEqual(s['scheme-1'].settings, {
    background: '#F7F3EA', background_gradient: '', text: '#141414', button: '#141414',
    button_label: '#F7F3EA', secondary_button_label: '#141414', shadow: '#141414',
  });
  assert.equal(s['scheme-2'].settings.background, '#0B0B0B');
  assert.equal(s['scheme-2'].settings.button, '#C9A13F');
  assert.equal(s['scheme-3'].settings.background, '#C9A13F');
  assert.equal(s['scheme-4'].settings.background, '#FFFFFF');
  assert.equal(s['scheme-5'].settings.background, '#0B0B0B');
  assert.equal(s['scheme-5'].settings.text, '#D9B44A');
});

test('square corners and scheme assignments', () => {
  const p = presetDawn();
  for (const k of ['buttons_radius', 'variant_pills_radius', 'inputs_radius', 'card_corner_radius', 'media_radius', 'badge_corner_radius']) {
    assert.equal(p[k], 0, k);
  }
  assert.equal(p.card_color_scheme, 'scheme-4');
  assert.equal(p.sale_badge_color_scheme, 'scheme-5');
  assert.equal(p.cart_color_scheme, 'scheme-1');
  assert.equal(p.cart_type, 'drawer');
});

test('regnum-head loads fonts, css and fallback favicon', async () => {
  const html = await renderFile('snippets/regnum-head.liquid', { settings: { favicon: null } });
  for (const s of ["font-family: 'Cinzel'", "font-family: 'Jost'", '/assets/cinzel-500.woff2', '/assets/jost.woff2', '/assets/regnum.css', '/assets/regnum-favicon.png', '--font-heading-family']) {
    assert.ok(html.includes(s), s);
  }
});

test('no fallback favicon when one is set', async () => {
  const html = await renderFile('snippets/regnum-head.liquid', { settings: { favicon: { src: 'x' } } });
  assert.ok(!html.includes('regnum-favicon.png'));
});

test('theme.liquid renders regnum-head after base.css', () => {
  const t = read('layout/theme.liquid');
  const at = t.indexOf("render 'regnum-head'");
  assert.ok(at > 0, 'regnum-head not rendered');
  assert.ok(at > t.indexOf("'base.css' | asset_url"));
});
