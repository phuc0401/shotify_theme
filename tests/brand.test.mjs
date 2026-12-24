import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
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
test('body copy uses lining numbers', () => {
  const css = read('assets/regnum.css');
  assert.equal(declsFor(css, 'body')['font-variant-numeric'], 'lining-nums');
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

test('regnum-head loads Bodoni Moda for display and Jost for text, and nothing else', async () => {
  const html = await renderFile('snippets/regnum-head.liquid', { settings: { favicon: null } });
  for (const s of ["font-family: 'Bodoni Moda'", "font-family: 'Jost'", '/assets/bodoni-moda.woff2', '/assets/jost.woff2', '/assets/regnum.css', '/assets/regnum-favicon.png', "--font-heading-family: 'Bodoni Moda', serif", "--font-body-family: 'Jost', sans-serif", "--regnum-font-ui: 'Jost', sans-serif"]) {
    assert.ok(html.includes(s), s);
  }
  assert.doesNotMatch(html, /cinzel|cormorant/i);
});

test('display font swaps in, so text never waits for it', async () => {
  const html = await renderFile('snippets/regnum-head.liquid', { settings: { favicon: null } });
  assert.match(html, /font-family: 'Bodoni Moda';[^}]*font-display: swap;/);
});

test('the display font is a real woff2 under 150 KB and the old fonts are gone', () => {
  const b = readFileSync(join(ROOT, 'assets', 'bodoni-moda.woff2'));
  assert.equal(b.subarray(0, 4).toString('latin1'), 'wOF2');
  assert.ok(b.length < 150 * 1024, `${b.length} bytes`);
  for (const f of ['cinzel-500.woff2', 'cormorant-garamond.woff2']) assert.ok(!existsSync(join(ROOT, 'assets', f)), f);
  assert.doesNotMatch(read('assets/regnum.css'), /cinzel|cormorant/i);
});

const DESK = '@media screen and (min-width: 750px)';
const lastDecl = (sel, media, prop) =>
  parseCss(read('assets/regnum.css')).filter((r) => r.selectors?.includes(sel) && r.media.join() === media).map((r) => decl(r.body, prop)).filter(Boolean).at(-1);

test('type scale: display 72/48, h1 48/36, h2 36/24, h3 24/21, body 18/16', () => {
  for (const [sel, phone, desk] of [['.h0', '4.8rem', '7.2rem'], ['h1', '3.6rem', '4.8rem'], ['.h1', '3.6rem', '4.8rem'], ['h2', '2.4rem', '3.6rem'], ['.h2', '2.4rem', '3.6rem'], ['h3', '2.1rem', '2.4rem'], ['.h3', '2.1rem', '2.4rem'], ['body', '1.6rem', '1.8rem']]) {
    assert.equal(lastDecl(sel, '', 'font-size'), phone, `${sel} phone`);
    assert.equal(lastDecl(sel, DESK, 'font-size'), desk, `${sel} desktop`);
  }
});

test('nothing in the brand layer is set in capitals, and Dawn captions are not either', () => {
  const css = read('assets/regnum.css');
  assert.doesNotMatch(css, /uppercase/);
  assert.equal(declsFor(css, '.caption-with-letter-spacing')['text-transform'], 'none');
});

test('small headings, card titles and accordion titles use Jost; big headings use Bodoni', () => {
  const css = read('assets/regnum.css');
  for (const sel of ['h4', 'h5', '.h4', '.h5', '.card__heading', '.accordion__title']) assert.equal(declsFor(css, sel)['font-family'], 'var(--regnum-font-ui)', sel);
  for (const sel of ['.regnum-widths__label', '.regnum-length__inches']) assert.equal(declsFor(css, sel)['font-family'], 'var(--font-heading-family)', sel);
});
