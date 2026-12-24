import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, renderFile, ROOT } from './helpers/liquid.mjs';
import { readJson, presetDawn, currentSettings } from './helpers/json.mjs';
import { cssRules, decl } from './helpers/css.mjs';

// Rules of the "Under the Loupe" redesign that cut across sections.

const css = () => read('assets/regnum.css');
const schema = (name) => JSON.parse(read(`sections/${name}.liquid`).split('{% schema %}')[1].split('{% endschema %}')[0]);
const DESK = '@media screen and (min-width: 750px)';
const lastDecl = (sel, media, prop) =>
  cssRules(css()).filter((r) => r.selectors?.includes(sel) && r.media.join() === media).map((r) => decl(r.body, prop)).filter(Boolean).at(-1);

test('sections no longer rise in on scroll', () => {
  for (const s of [presetDawn(), currentSettings()]) assert.equal(s.animations_reveal_on_scroll, false);
});

test('REXHELM sections offer space above and below in three steps', () => {
  for (const name of ['regnum-width-tiles', 'regnum-length-guide', 'regnum-image-grid', 'regnum-specs']) {
    for (const id of ['spacing_top', 'spacing_bottom']) {
      const s = schema(name).settings.find((x) => x.id === id);
      assert.ok(s, `${name} ${id}`);
      assert.deepEqual([s.type, s.options.map((o) => o.value), s.default], ['select', ['144', '72', '24'], '72'], `${name} ${id}`);
    }
  }
});

test('the spacing setting becomes a class, 72 when unset', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', { section: { id: 's', settings: { heading: 'H', spacing_top: '144' }, blocks: [] } });
  assert.match(html, /regnum-section regnum-section--pt-144 regnum-section--pb-72/);
});

test('spacing steps: 144 is 96 on phones, 72 is 48, 24 stays 24', () => {
  for (const [n, phone, desk] of [['144', '9.6rem', '14.4rem'], ['72', '4.8rem', '7.2rem'], ['24', '2.4rem', '2.4rem']]) {
    for (const [side, prop] of [['pt', 'padding-top'], ['pb', 'padding-bottom']]) {
      const sel = `.regnum-section--${side}-${n}`;
      assert.equal(lastDecl(sel, '', prop), phone, `${sel} phone`);
      assert.equal(lastDecl(sel, DESK, prop) ?? lastDecl(sel, '', prop), desk, `${sel} desktop`);
    }
  }
});

test('nothing is centred and no section has an eyebrow', () => {
  assert.doesNotMatch(css(), /text-align:\s*center|justify-content:\s*center|regnum-eyebrow/);
  for (const f of ['regnum-hero', 'regnum-craft', 'regnum-image-grid', 'regnum-specs']) {
    assert.ok(!schema(f).settings.some((s) => s.id === 'eyebrow'), f);
    assert.doesNotMatch(read(`sections/${f}.liquid`), /regnum-eyebrow/, f);
  }
  const home = readJson('templates/index.json');
  for (const [k, s] of Object.entries(home.sections)) assert.ok(!('eyebrow' in (s.settings ?? {})), k);
  assert.deepEqual([home.sections.faq.settings.caption, home.sections.faq.settings.heading_alignment], ['', 'left']);
  assert.deepEqual([home.sections.faq_link.settings.content_alignment, home.sections.faq_link.settings.desktop_content_position], ['left', 'left']);
});

// Dawn's section stylesheets load after the brand layer (they are linked inside each section),
// so these overrides need one more class than Dawn's own rule to win.
test('the FAQ column starts at the same left edge as every other section', () => {
  const sel = '.collapsible-content .collapsible-content-wrapper-narrow';
  assert.equal(lastDecl(sel, '', 'max-width'), 'var(--page-width)');
  assert.equal(lastDecl(sel, '', 'padding'), '0 1.5rem');
  assert.equal(lastDecl(sel, DESK, 'padding'), '0 5rem');
});

test('a full-width text section (the "All questions" button) starts at the page edge on phones too', () => {
  assert.equal(lastDecl('.rich-text--full-width .rich-text__wrapper', '', 'width'), '100%');
});

// Pages (size guide, our story, contact) use Dawn's narrow column, which Dawn centres; here it
// starts at the page edge like the sections around it and keeps lines at a readable length.
test('page text starts at the same left edge as the sections around it, at a readable width', () => {
  const sel = '.page-width.page-width--narrow';
  assert.equal(lastDecl(sel, '', 'max-width'), 'var(--page-width)');
  assert.equal(lastDecl(sel, '', 'padding-left'), '1.5rem');
  assert.equal(lastDecl(sel, '', 'padding-right'), '1.5rem');
  assert.equal(lastDecl(sel, DESK, 'padding-left'), '5rem');
  assert.equal(lastDecl(sel, DESK, 'padding-right'), '5rem');
  assert.equal(lastDecl('.page-width.page-width--narrow > *', '', 'max-width'), '72.6rem');
  // The same element carries the section's own top and bottom spacing (section-<id>-padding),
  // so the sides are set one by one: a padding shorthand here would zero that spacing.
  for (const media of ['', DESK]) assert.equal(lastDecl(sel, media, 'padding'), undefined);
});

test('size guide: the text above the velvet band has room below it', () => {
  assert.equal(readJson('templates/page.size-guide.json').sections.main.settings.padding_bottom, 72);
});

test('length marks stay readable where the drawing\'s outline runs behind them', () => {
  const sel = '.regnum-length__mark';
  assert.equal(lastDecl(sel, '', 'paint-order'), 'stroke');
  assert.equal(lastDecl(sel, '', 'stroke'), 'rgb(var(--color-background))');
  assert.equal(lastDecl(sel, '', 'stroke-width'), '4px');
});

test('keyboard focus stays visible: the brand layer never removes outlines', () => {
  assert.doesNotMatch(css(), /outline:\s*(none|0)\b/);
});

test('no gradient anywhere except the metal swatches', () => {
  assert.doesNotMatch(css().replace(/--regnum-(gold|silver)-gradient:[^;]+;/g, ''), /gradient\(/);
  assert.doesNotMatch(css(), /regnum-hero__media::after/);
});

const SHOP_COPY = ['templates/index.json', 'templates/product.json', 'templates/page.size-guide.json', 'sections/header-group.json', 'sections/footer-group.json',
  ...['regnum-hero', 'regnum-width-tiles', 'regnum-length-guide', 'regnum-image-grid', 'regnum-specs'].map((n) => `sections/${n}.liquid`)];

test('shop copy has no middle dots and no king puns', () => {
  for (const f of SHOP_COPY) {
    const t = read(f);
    assert.doesNotMatch(t, /·|\\u00b7/, `${f}: middle dot`);
    assert.doesNotMatch(t, /\breign|\bcourt\b|presence/i, `${f}: pun`);
  }
});

test('product title is h2-sized and prices use even-width numbers', () => {
  assert.match(css(), /\.product__title h1 \{[^}]*font-size: 3\.6rem;/);
  assert.match(css(), /\.price \{[^}]*font-variant-numeric: tabular-nums lining-nums;/);
});

// 100vw counts a classic scrollbar (Windows), while the page-width sections centre inside the
// space next to it, so a vw-based hero inset sat 7.5px right of every section below it.
test('the hero text lines up with the sections below when the browser shows a scrollbar', () => {
  assert.equal(lastDecl('.regnum-hero', '', 'container-type'), 'inline-size');
  const pad = lastDecl('.regnum-hero__content', DESK, 'padding');
  assert.doesNotMatch(pad, /vw/);
  assert.match(pad, /calc\(\(100cqw - var\(--page-width\)\) \/ 2 \+ 5rem\)/);
});

// At 24px, automatic optical sizing picks Bodoni's high-contrast cut, whose hairlines fade on
// ordinary (1x) screens: "24" read as "21". The text cut keeps every stroke.
test('length numerals keep their thin strokes on ordinary screens', () => {
  assert.equal(lastDecl('.regnum-length__inches', '', 'font-variation-settings'), "'opsz' 11");
});

// ---------- Finishing touches (from the final review) ----------

// [ids, classes/attributes/pseudo-classes, elements] for the simple selectors used here.
const specificity = (sel) => [
  (sel.match(/#[\w-]+/g) || []).length,
  (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length,
  (sel.replace(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|::?[\w-]+/g, ' ').match(/(^|[\s>+~])[a-z][\w-]*/gi) || []).length,
];
const beats = (a, b) => {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
};

// Dawn's cart stylesheet loads after the brand layer, so the override needs more weight than Dawn's rule.
test("cart table headings are in sentence case, outranking Dawn's capitals", () => {
  const dawn = cssRules(read('assets/component-cart-items.css')).filter((r) => /text-transform:\s*uppercase/.test(r.body));
  assert.ok(dawn.length > 0);
  const ours = cssRules(css()).filter((r) => decl(r.body, 'text-transform') === 'none').flatMap((r) => r.selectors);
  for (const d of dawn.flatMap((r) => r.selectors)) {
    assert.ok(ours.some((s) => s.includes('.cart-items') && s.endsWith(' th') && beats(specificity(s), specificity(d))), d);
  }
});

test('a loupe band added from the editor starts on velvet, where its photos belong', () => {
  assert.equal(schema('regnum-width-tiles').settings.find((x) => x.id === 'color_scheme').default, 'scheme-2');
});

test('editor defaults are in sentence case', () => {
  const titleCase = (v) => {
    const words = String(v).split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
    return words.length >= 2 && words.every((w) => /^[A-Z]/.test(w));
  };
  const names = readdirSync(join(ROOT, 'sections')).filter((f) => /^regnum-.*\.liquid$/.test(f)).map((f) => f.replace('.liquid', ''));
  for (const name of names) {
    const sc = schema(name);
    const values = [
      ...(sc.settings || []).map((x) => x.default),
      ...(sc.blocks || []).flatMap((b) => (b.settings || []).map((x) => x.default)),
      ...(sc.presets || []).flatMap((p) => [...Object.values(p.settings || {}), ...(p.blocks || []).flatMap((b) => Object.values(b.settings || {}))]),
    ].filter((v) => typeof v === 'string' && !/^(scheme-|#|\/|shopify:)/.test(v));
    for (const v of values) assert.ok(!titleCase(v), `${name}: "${v}"`);
  }
});

test('no text in the brand layer is tracked wider than 0.02em', () => {
  for (const r of cssRules(css())) {
    const v = decl(r.body, 'letter-spacing');
    if (!v || v === '0' || v.startsWith('var(')) continue;
    const m = v.match(/^(-?[\d.]+)em$/);
    assert.ok(m, `${r.selectors.join(', ')}: ${v} (use em)`);
    assert.ok(Number(m[1]) <= 0.02, `${r.selectors.join(', ')}: ${v}`);
  }
});

test('product option labels are 14px like every other label', () => {
  assert.equal(lastDecl('.regnum-swatches__label', '', 'font-size'), '1.4rem');
});

test('big headings set close at 1.05; small Jost headings keep Dawn line spacing', () => {
  for (const sel of ['h1', 'h2', 'h3', '.h1', '.h2', '.h3']) assert.equal(lastDecl(sel, '', 'line-height'), '1.05', sel);
  for (const sel of ['.card__heading', '.accordion__title', '.footer-block__heading']) {
    assert.equal(lastDecl(sel, '', 'line-height'), 'calc(1 + 0.3 / max(1, var(--font-heading-scale)))', sel);
  }
});

test('footer headings are small headings, so they use Jost', () => {
  assert.equal(lastDecl('.footer-block__heading', '', 'font-family'), 'var(--regnum-font-ui)');
});

test('the hero heading wraps into even lines', () => {
  assert.equal(lastDecl('.regnum-hero__heading', '', 'text-wrap'), 'balance');
});

test('the 24 spacing step is one rule for every screen size', () => {
  assert.equal(lastDecl('.regnum-section--pt-24', DESK, 'padding-top'), undefined);
  assert.equal(lastDecl('.regnum-section--pb-24', DESK, 'padding-bottom'), undefined);
});

test('every self-hosted font ships with its licence', () => {
  const fonts = readdirSync(join(ROOT, 'assets')).filter((f) => f.endsWith('.woff2'));
  assert.ok(fonts.length > 0);
  for (const f of fonts) {
    const lic = join(ROOT, 'licenses', f.replace('.woff2', '-OFL.txt'));
    assert.ok(existsSync(lic), lic);
    const text = read(join('licenses', f.replace('.woff2', '-OFL.txt')));
    assert.match(text, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(text, /^Copyright \d{4} The .+ Project Authors/);
  }
});
