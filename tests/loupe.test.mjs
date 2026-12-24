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

test('only the hero is centred, and no section has an eyebrow', () => {
  for (const r of cssRules(css())) {
    if (/text-align:\s*center|justify-content:\s*center/.test(r.body)) {
      assert.ok(r.selectors.every((s) => s.startsWith('.regnum-hero')), r.selectors.join(', '));
    }
  }
  assert.doesNotMatch(css(), /regnum-eyebrow/);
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
  assert.match(css(), /\.product__title h1 \{[^}]*font-size: 2\.8rem;/);
  assert.match(css(), /\.price \{[^}]*font-variant-numeric: tabular-nums lining-nums;/);
});

// The hero is the one centred moment: the photo fills the band (nearly the whole first screen on a
// computer), dimmed so the white capitals read over the stones, with the text centred on top.
test('the hero photo fills the band, dimmed, with its text centred over it', () => {
  assert.equal(lastDecl('.regnum-hero__inner', '', 'grid-template-areas'), "'stack'");
  for (const sel of ['.regnum-hero__media', '.regnum-hero__content']) assert.equal(lastDecl(sel, '', 'grid-area'), 'stack', sel);
  assert.equal(lastDecl('.regnum-hero__content', '', 'text-align'), 'center');
  assert.equal(lastDecl('.regnum-hero__actions', '', 'justify-content'), 'center');
  assert.match(lastDecl('.regnum-hero__img', '', 'filter'), /^brightness\(0\.[4-7]\d*\)$/);
  assert.match(lastDecl('.regnum-hero__inner', '', 'min-height'), /svh/);
  assert.match(lastDecl('.regnum-hero__inner', DESK, 'min-height'), /svh/);
});

test('the hero photo sits behind the text and never sets the height of the band', () => {
  // A square photo left in the flow makes the band as tall as the screen is wide.
  assert.equal(lastDecl('.regnum-hero__img', '', 'position'), 'absolute');
  assert.equal(lastDecl('.regnum-hero__img', '', 'inset'), '0');
  assert.equal(lastDecl('.regnum-hero__media', '', 'position'), 'relative');
});

test('the hero sentence is set in small spaced capitals, like an engraving under the line', () => {
  assert.equal(lastDecl('.regnum-hero__text', '', 'text-transform'), 'uppercase');
  assert.equal(lastDecl('.regnum-hero__text', '', 'letter-spacing'), '0.16em');
});

// ---------- Header, announcement bar and footer ----------

const WIDE = '@media screen and (min-width: 990px)';

test('the header puts the logo on the left, the menu in the middle and the icons on the right', () => {
  const h = readJson('sections/header-group.json').sections.header.settings;
  assert.deepEqual([h.logo_position, h.mobile_logo_position], ['middle-left', 'center']);
  // Dawn's middle-left keeps the menu beside the logo (auto auto 1fr); equal outer columns centre it.
  assert.equal(lastDecl('.header--middle-left.header--has-menu:not(.drawer-menu)', WIDE, 'grid-template-columns'), '1fr auto 1fr');
});

test('the announcement is a small spaced label in Jost capitals', () => {
  const sel = '.announcement-bar__message';
  assert.equal(lastDecl(sel, '', 'font-family'), 'var(--regnum-font-ui)');
  assert.equal(lastDecl(sel, '', 'font-size'), '1.1rem');
  assert.equal(lastDecl(sel, '', 'font-weight'), '500');
  assert.equal(lastDecl(sel, '', 'text-transform'), 'uppercase');
  assert.equal(lastDecl(sel, '', 'letter-spacing'), 'var(--regnum-tracking-label)');
});

test('footer links and the copyright line are small spaced capitals', () => {
  // Scoped under .footer: section-footer.css loads after regnum.css and sets the link size at (0,2,0).
  for (const [sel, size] of [['.footer .footer-block__details-content .list-menu__item--link', '1.2rem'], ['.footer .copyright__content', '1.1rem']]) {
    assert.equal(lastDecl(sel, '', 'font-family'), 'var(--regnum-font-ui)', sel);
    assert.equal(lastDecl(sel, '', 'font-size'), size, sel);
    assert.equal(lastDecl(sel, '', 'text-transform'), 'uppercase', sel);
    assert.equal(lastDecl(sel, '', 'letter-spacing'), 'var(--regnum-tracking-label)', sel);
  }
});

test('the newsletter keeps the left edge of the footer columns', () => {
  assert.equal(lastDecl('.footer .footer-block--newsletter', '', 'align-items'), 'flex-start');
  assert.equal(lastDecl('.footer .footer-block__newsletter', '', 'text-align'), 'left');
  assert.equal(lastDecl('.footer .newsletter-form', '', 'align-items'), 'flex-start');
  assert.equal(lastDecl('.footer .newsletter-form', '', 'margin'), '0');
});

// ---------- Product page ----------

test('photos and details split the product page 55/45, so the title and size boxes have room', () => {
  assert.equal(readJson('templates/product.json').sections.main.settings.media_size, 'medium');
});

test('size choices sit on one row in equal boxes', () => {
  const box = '.product-form__input.product-form__input--pill';
  assert.equal(lastDecl(box, '', 'display'), 'flex');
  assert.equal(lastDecl(box, '', 'flex-wrap'), 'nowrap');
  assert.equal(lastDecl(box, '', 'gap'), '0.8rem');
  // Dawn's pill rule is (0,2,2) and loads after this file: the extra class wins.
  const pill = `${box} input[type='radio'] + label`;
  assert.deepEqual(['flex', 'min-width', 'margin', 'padding'].map((p) => lastDecl(pill, '', p)), ['1 1 0', '0', '0', '1.1rem 0.4rem']);
});

test('perk labels under the icons are small spaced capitals, not headings', () => {
  const sel = '.icon-with-text .h4';
  assert.equal(lastDecl(sel, '', 'font-family'), 'var(--regnum-font-ui)');
  assert.equal(lastDecl(sel, '', 'font-size'), '1.1rem');
  assert.equal(lastDecl(sel, '', 'font-weight'), '500');
  assert.equal(lastDecl(sel, '', 'text-transform'), 'uppercase');
  assert.equal(lastDecl(sel, '', 'letter-spacing'), 'var(--regnum-tracking-label)');
});

test('with two chains, the shop page shows them two to a row, as large as on the homepage', () => {
  const grid = readJson('templates/collection.json').sections['product-grid'].settings;
  assert.deepEqual([grid.columns_desktop, grid.columns_mobile], [2, '2']);
});

// Dawn tints these backdrops with the text colour, which is white on this theme. Each selector
// outranks Dawn's own: several of Dawn's files load after this one.
const SCRIMS = [
  ['.drawer .cart-drawer__overlay', 'background-color'],
  [".header__icon--menu[aria-expanded='true']::before", 'background'],
  ['.mobile-facets__wrapper .mobile-facets', 'background-color'],
  ['.js menu-drawer.mobile-facets__wrapper > details > summary::before', 'background'],
  ['.js menu-drawer.mobile-facets__wrapper > details[open]:not(.menu-opening) > summary::before', 'background'],
  ['body .cart-disclosure-modal', 'background'],
];

test('backdrops behind the cart, the phone menu and the filters darken the page', () => {
  assert.match(css(), /--regnum-scrim: rgba\(0, 0, 0, 0\.6\);/);
  for (const [sel, prop] of SCRIMS) assert.equal(lastDecl(sel, '', prop), 'var(--regnum-scrim)', sel);
});

test('Judge.me stars and the write-a-review button stay visible on the dark pages', () => {
  // Judge.me paints them with colours chosen in the app; black ones would vanish here.
  // Its settings style is (0,1,0) and loads later, so these carry the widget class.
  assert.equal(lastDecl('.jdgm-widget .jdgm-star', '', 'color'), 'rgb(var(--color-foreground))');
  const btn = '.jdgm-widget .jdgm-write-rev-link';
  assert.deepEqual(['background-color', 'color', 'border-color'].map((p) => lastDecl(btn, '', p)),
    ['rgb(var(--color-button))', 'rgb(var(--color-button-text))', 'rgb(var(--color-button))']);
});

// ---------- Finishing touches (from the final review) ----------

test("cart table headings keep Dawn's capitals, like every other label", () => {
  const ours = cssRules(css()).filter((r) => decl(r.body, 'text-transform') === 'none').flatMap((r) => r.selectors);
  assert.ok(!ours.some((s) => s.includes('.cart-items')), ours.join(', '));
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

test('letter spacing is set in em, never negative and never wider than 0.16em', () => {
  for (const r of cssRules(css())) {
    const v = decl(r.body, 'letter-spacing');
    if (!v || v === '0' || v.startsWith('var(')) continue;
    const m = v.match(/^(-?[\d.]+)em$/);
    assert.ok(m, `${r.selectors.join(', ')}: ${v} (use em)`);
    assert.ok(Number(m[1]) >= 0 && Number(m[1]) <= 0.16, `${r.selectors.join(', ')}: ${v}`);
  }
});

test('product option labels are 12px capitals like every other label', () => {
  for (const sel of ['.regnum-swatches__label', '.form__label']) {
    assert.equal(lastDecl(sel, '', 'font-size'), '1.2rem', sel);
    assert.equal(lastDecl(sel, '', 'text-transform'), 'uppercase', sel);
  }
});

test('big headings set at 1.15; small headings, card, accordion and footer titles at 1.35', () => {
  for (const sel of ['h1', 'h2', 'h3', '.h1', '.h2', '.h3']) assert.equal(lastDecl(sel, '', 'line-height'), '1.15', sel);
  for (const sel of ['.card__heading', '.accordion__title', '.footer-block__heading']) assert.equal(lastDecl(sel, '', 'line-height'), '1.35', sel);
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
