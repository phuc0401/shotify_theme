import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderFile, read, ROOT } from './helpers/liquid.mjs';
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
  for (const s of ["font-family: 'Cinzel'", "font-family: 'Jost'", "font-family: 'Cormorant Garamond'", '/assets/cinzel-500.woff2', '/assets/jost.woff2', '/assets/cormorant-garamond.woff2', '/assets/regnum.css', '/assets/regnum-favicon.png', '--font-heading-family', "--font-body-family: 'Cormorant Garamond', serif", "--regnum-font-ui: 'Jost', sans-serif"]) {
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

// ---------- CSS rules by selector ----------
const cssRules = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    sels: sel.split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
    decls: Object.fromEntries(
      body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).filter(([k, v]) => k && v),
    ),
  }));
const declsFor = (css, sel) => Object.assign({}, ...cssRules(css).filter((r) => r.sels.includes(sel)).map((r) => r.decls));

test('FAQ caption looks like the other section eyebrows', () => {
  const css = read('assets/regnum.css');
  const eyebrow = declsFor(css, '.regnum-eyebrow');
  const caption = declsFor(css, '.collapsible-content .caption-with-letter-spacing');
  for (const k of ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform', 'color']) {
    assert.equal(caption[k], eyebrow[k], k);
  }
  assert.equal(
    declsFor(css, '.color-scheme-2 .collapsible-content .caption-with-letter-spacing').color,
    declsFor(css, '.color-scheme-2 .regnum-eyebrow').color,
  );
});

test('small gold labels stay readable on every color scheme', () => {
  const css = read('assets/regnum.css');
  const schemes = presetDawn().color_schemes;
  const resolve = (v, scheme) => {
    const m = v.match(/^var\(--([a-z0-9-]+)\)$/);
    if (m) return token(m[1]);
    if (/^rgba?\(var\(--color-foreground\)\)$/.test(v)) return schemes[scheme].settings.text;
    throw new Error(`unresolved color ${v}`);
  };
  for (const scheme of ['scheme-1', 'scheme-2', 'scheme-3', 'scheme-4', 'scheme-5']) {
    const bg = schemes[scheme].settings.background;
    for (const sel of ['.regnum-eyebrow', '.regnum-grid__subtitle', '.regnum-grid__title', '.collapsible-content .caption-with-letter-spacing']) {
      const color = resolve(declsFor(css, `.color-${scheme} ${sel}`).color ?? declsFor(css, sel).color ?? 'none', scheme);
      assert.ok(contrast(color, bg) >= 4.5, `${sel} on ${scheme}: ${color} on ${bg} = ${contrast(color, bg).toFixed(2)}`);
    }
  }
});

// ---------- Body copy in Cormorant Garamond, interface text in Jost ----------
test('the body font file is a real woff2', () => {
  const b = readFileSync(join(ROOT, 'assets', 'cormorant-garamond.woff2'));
  assert.equal(b.subarray(0, 4).toString('latin1'), 'wOF2');
});

test('body copy is larger, darker and uses lining numbers', () => {
  const css = read('assets/regnum.css');
  const body = declsFor(css, 'body');
  assert.equal(body['font-variant-numeric'], 'lining-nums');
  assert.ok(parseFloat(body['font-size']) >= 1.7, body['font-size']);
  assert.match(declsFor(css, "[class*='color-scheme-']").color ?? '', /rgba\(var\(--color-foreground\), 0\.8[5-9]\)/);
});

test('menus, buttons, labels and fields keep the Jost interface font', () => {
  const css = read('assets/regnum.css');
  for (const sel of [
    '.regnum-eyebrow', '.collapsible-content .caption-with-letter-spacing', '.button', '.regnum-length__mark',
    '.regnum-width-name', '.regnum-section__sub', '.regnum-widths__name', '.regnum-length__label', '.regnum-link',
    '.regnum-grid__subtitle', '.regnum-specs__label', '.header__menu-item', '.menu-drawer__menu-item', '.form__label',
    ".product-form__input input[type='radio'] + label", '.field__input', '.select__select', '.quantity__input', '.badge',
  ]) {
    assert.equal(declsFor(css, sel)['font-family'], 'var(--regnum-font-ui)', sel);
  }
});

test('body-copy blocks are sized for Cormorant, which runs small', () => {
  const css = read('assets/regnum.css');
  const rem = (sel) => parseFloat(declsFor(css, sel)['font-size']);
  for (const sel of ['.regnum-savings', '.regnum-hero__text', '.regnum-craft__item', '.regnum-length__note', '.regnum-section__lede', '.regnum-grid__text', '.regnum-specs__value']) {
    assert.ok(rem(sel) >= 1.6, `${sel}: ${declsFor(css, sel)['font-size']}`);
  }
  assert.ok(parseFloat(declsFor(css, 'body')['line-height']) <= 1.7);
  assert.equal(declsFor(css, '.regnum-swatches__label')['font-family'], 'var(--regnum-font-ui)');
});

test('the former shop name is written nowhere in the theme', () => {
  // Lower-case regnum-* file names, CSS classes and ids are internal and stay.
  const dirs = ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];
  const hits = dirs.flatMap((dir) =>
    readdirSync(join(ROOT, dir), { recursive: true })
      .filter((f) => /\.(liquid|json|css|js)$/.test(f))
      .filter((f) => readFileSync(join(ROOT, dir, f), 'utf8').includes('REGNUM'))
      .map((f) => `${dir}/${f}`)
  );
  assert.deepEqual(hits, []);
});
