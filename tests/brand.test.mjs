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

const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const token = (name) => read('assets/regnum.css').match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))[1];

test('small muted-gold text meets WCAG AA on ivory and white', () => {
  for (const bg of ['#F7F3EA', '#FFFFFF']) assert.ok(contrast(token('regnum-gold-muted'), bg) >= 4.5, bg);
});

test('width name on a selected pill switches to light gold', () => {
  const css = read('assets/regnum.css');
  assert.match(css, /input\[type='radio'\]:checked \+ label \.regnum-width-name\s*\{\s*color: var\(--regnum-gold-light\)/);
  assert.ok(contrast(token('regnum-gold-light'), '#141414') >= 4.5);
});

test('theme font settings are system fonts, so no unused font is downloaded', () => {
  const p = presetDawn();
  // Shopify's system sans handle uses underscores; an unknown handle makes Shopify reject
  // the whole settings_data.json (no color schemes at all).
  for (const k of ['type_header_font', 'type_body_font']) {
    assert.equal(p[k], 'sans_serif_n4', k);
    assert.match(p[k], /^[a-z0-9]+(_[a-z0-9]+)*_[nib][1-9]$/, k);
  }
});

test('prices show without the currency code', () => {
  assert.equal(presetDawn().currency_code_enabled, false);
});

test('newsletter and footer headings are gold on noir', () => {
  const css = read('assets/regnum.css');
  for (const sel of ['.newsletter__wrapper.color-scheme-2 h2', '.footer.color-scheme-2 .footer-block__heading']) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(css, new RegExp(`${esc}[^{]*\\{[^}]*color: var\\(--regnum-gold\\)`), sel);
  }
  assert.ok(contrast(token('regnum-gold'), '#0B0B0B') >= 4.5);
});
