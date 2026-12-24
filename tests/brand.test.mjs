import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderFile, read, ROOT } from './helpers/liquid.mjs';
import { presetDawn, currentSettings } from './helpers/json.mjs';
import { cssRules as parseCss, decl } from './helpers/css.mjs';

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

// ---------- CSS rules by selector ----------
const cssRules = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    sels: sel.split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
    decls: Object.fromEntries(
      body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).filter(([k, v]) => k && v),
    ),
  }));
const declsFor = (css, sel) => Object.assign({}, ...cssRules(css).filter((r) => r.sels.includes(sel)).map((r) => r.decls));

// ---------- Body copy in Cormorant Garamond, interface text in Jost ----------
test('the body font file is a real woff2', () => {
  const b = readFileSync(join(ROOT, 'assets', 'cormorant-garamond.woff2'));
  assert.equal(b.subarray(0, 4).toString('latin1'), 'wOF2');
});

test('body copy uses lining numbers', () => {
  const css = read('assets/regnum.css');
  assert.equal(declsFor(css, 'body')['font-variant-numeric'], 'lining-nums');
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

const SCHEMES = {
  'scheme-1': { background: '#FFFFFF', text: '#000000', button: '#000000', button_label: '#FFFFFF', secondary_button_label: '#000000', shadow: '#000000' },
  'scheme-2': { background: '#000000', text: '#FFFFFF', button: '#FFFFFF', button_label: '#000000', secondary_button_label: '#FFFFFF', shadow: '#000000' },
  'scheme-3': { background: '#000000', text: '#A3A3A3', button: '#FFFFFF', button_label: '#000000', secondary_button_label: '#FFFFFF', shadow: '#000000' },
  'scheme-4': { background: '#FFFFFF', text: '#000000', button: '#000000', button_label: '#FFFFFF', secondary_button_label: '#000000', shadow: '#000000' },
  'scheme-5': { background: '#000000', text: '#FFFFFF', button: '#FFFFFF', button_label: '#000000', secondary_button_label: '#FFFFFF', shadow: '#000000' },
};

test('colour schemes are velvet, white and steel, live and in the preset', () => {
  for (const schemes of [presetDawn().color_schemes, currentSettings().color_schemes]) {
    for (const [id, want] of Object.entries(SCHEMES)) {
      const { background_gradient, ...rest } = schemes[id].settings;
      assert.equal(background_gradient, '', id);
      assert.deepEqual(Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.toUpperCase()])), want, id);
    }
  }
});

test('the brand layer has four colour tokens and no gold, cream, red or beige', () => {
  for (const [name, hex] of [['regnum-velvet', '#000000'], ['regnum-white', '#ffffff'], ['regnum-graphite', '#5e5e5e'], ['regnum-steel', '#a3a3a3']]) {
    assert.equal(token(name).toLowerCase(), hex, name);
  }
  const css = read('assets/regnum.css').toLowerCase().replace(/--regnum-(gold|silver)-gradient:[^;]+;/g, '');
  for (const gone of ['--regnum-noir', '--regnum-ivory', '--regnum-ink', '--regnum-gold:', '--regnum-gold-light', '--regnum-gold-muted', '--regnum-sale', 'var(--regnum-gold)', '#f7f3ea', '#0b0b0b', '#141414', '#c9a13f', '#d9b44a', '#efe6d2', '#c9bb95', '#d9cfb5', '#6b5a2f', '#a8341f']) {
    assert.ok(!css.includes(gone), gone);
  }
});

test('secondary text reads at 4.5:1 or more on every scheme', () => {
  const rules = parseCss(read('assets/regnum.css'));
  for (const id of Object.keys(SCHEMES)) {
    const rule = rules.find((r) => r.media.length === 0 && r.selectors?.includes(`.color-${id}`) && decl(r.body, '--regnum-muted'));
    assert.ok(rule, `${id} sets --regnum-muted`);
    const name = decl(rule.body, '--regnum-muted').match(/^var\(--([a-z-]+)\)$/)[1];
    const ratio = contrast(token(name), SCHEMES[id].background);
    assert.ok(ratio >= 4.5, `${id}: ${ratio.toFixed(2)}`);
  }
});

test('text is the scheme colour at full strength', () => {
  const css = read('assets/regnum.css');
  for (const sel of ['body', "[class*='color-scheme-']"]) assert.equal(declsFor(css, sel).color, 'rgb(var(--color-foreground))', sel);
});

test('savings line and width names are secondary grey; a selected pill keeps its own text colour', () => {
  const css = read('assets/regnum.css');
  assert.equal(declsFor(css, '.regnum-savings').color, 'var(--regnum-muted)');
  assert.equal(declsFor(css, '.regnum-width-name').color, 'var(--regnum-muted)');
  assert.equal(declsFor(css, ".product-form__input--pill input[type='radio']:checked + label .regnum-width-name").color, 'inherit');
});
