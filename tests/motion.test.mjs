// Motion on the store stays few, soft and quiet, so it never cheapens the look or makes a
// shopper wait: what a page opens on is there at once, and only what you scroll to rises in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderFile, read, ROOT } from './helpers/liquid.mjs';
import { readJson } from './helpers/json.mjs';
import { cssRules, decl, rulesFor } from './helpers/css.mjs';

const base = cssRules(read('assets/base.css'));
const card = cssRules(read('assets/component-card.css'));
const cartDrawer = cssRules(read('assets/component-cart-drawer.css'));
const menuDrawer = cssRules(read('assets/component-menu-drawer.css'));
const only = (rules, selector) => {
  const found = rulesFor(rules, selector).filter((r) => r.media.length === 0);
  assert.ok(found.length > 0, `no rule for ${selector}`);
  return found.map((r) => r.body).join(';');
};
// Objects made inside the stand-in page come from another realm; compare their contents.
const plain = (x) => JSON.parse(JSON.stringify(x));
const keyframes = (name) => base.find((r) => r.keyframes === name);

// ---- The product photo gallery, run with a stand-in page ----

function gallery({ reduceMotion = false, phone = false } = {}) {
  let MediaGallery;
  const pageScrolls = [];
  const window = {
    matchMedia: (q) => ({ matches: q.includes('reduced-motion') ? reduceMotion : !phone }),
    scrollTo: (o) => pageScrolls.push(o),
    setTimeout: (fn) => fn(),
    scrollY: 1000,
    pauseAllMedia() {},
  };
  vm.runInNewContext(read('assets/media-gallery.js'), {
    window,
    HTMLElement: class {},
    Event: class {},
    debounce: (fn) => fn,
    document: { querySelector: () => null },
    customElements: { get: () => undefined, define: (_, c) => { MediaGallery = c; } },
  });
  const list = {
    items: [],
    sideScrolls: 0,
    get firstChild() { return this.items[0]; },
    prepend(el) { this.items = [el, ...this.items.filter((x) => x !== el)]; },
    scrollTo() { this.sideScrolls += 1; },
  };
  const photo = (id, active) => {
    const classes = new Set(active ? ['is-active'] : []);
    return {
      dataset: { mediaId: id },
      parentElement: list,
      offsetLeft: 0,
      // The shopper has scrolled down to the size buttons, past the top of the photo.
      getBoundingClientRect: () => ({ top: -400 }),
      querySelector: () => null,
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    };
  };
  list.items = [photo('main-front', true), photo('main-side', false)];
  const g = Object.create(MediaGallery.prototype);
  g.elements = {
    viewer: {
      querySelector: (sel) => list.items.find((p) => sel.includes(`"${p.dataset.mediaId}"`)) ?? null,
      querySelectorAll: () => [...list.items],
    },
    thumbnails: null,
    liveRegion: null,
  };
  g.mql = window.matchMedia('(min-width: 750px)');
  return { g, pageScrolls, list };
}

test('picking a size whose photo is already shown leaves the page where it is', () => {
  for (const phone of [false, true]) {
    const { g, pageScrolls, list } = gallery({ phone });
    g.setActiveMedia('main-front', true);
    assert.deepEqual(pageScrolls, [], `${phone ? 'phone' : 'computer'}: the page scrolled up to the same photo`);
    assert.equal(list.sideScrolls, 0, `${phone ? 'phone' : 'computer'}: the photo strip jumped back`);
  }
});

test('a size with its own photo still brings it into view, without gliding for shoppers who ask for less motion', () => {
  const normal = gallery();
  normal.g.setActiveMedia('main-side', true);
  assert.deepEqual(plain(normal.pageScrolls), [{ top: 600, behavior: 'smooth' }]);

  const calm = gallery({ reduceMotion: true });
  calm.g.setActiveMedia('main-side', true);
  assert.deepEqual(plain(calm.pageScrolls), [{ top: 600, behavior: 'auto' }]);
});

// ---- What a page opens on is there at once ----

test('content a page opens on does not fade or rise in', () => {
  const files = [
    ...readdirSync(join(ROOT, 'sections')).filter((f) => f.startsWith('main-')).map((f) => `sections/${f}`),
    'snippets/facets.liquid',
    'snippets/product-media-gallery.liquid',
  ];
  for (const f of files) assert.doesNotMatch(read(f), /scroll-trigger|data-cascade/, f);
});

// ---- Homepage sections rise in once, quietly, all in the same way ----

const home = readJson('templates/index.json');
const homeSection = (key) => {
  const s = home.sections[key];
  return {
    id: key,
    settings: s.settings,
    blocks: (s.block_order || []).map((id) => ({ id, shopify_attributes: '', ...s.blocks[id] })),
  };
};
const reveals = (html) => (html.match(/scroll-trigger animate--slide-in/g) || []).length;

test('each REXHELM homepage section below the hero rises in once, only when the theme setting is on', async () => {
  const below = home.order.filter((k) => home.sections[k].type.startsWith('regnum-') && k !== 'hero');
  assert.deepEqual(below, ['widths', 'craft', 'length', 'size_worn', 'details', 'worn', 'specs']);
  for (const key of below) {
    const file = `sections/${home.sections[key].type}.liquid`;
    const on = await renderFile(file, { section: homeSection(key), settings: { animations_reveal_on_scroll: true } });
    const off = await renderFile(file, { section: homeSection(key), settings: { animations_reveal_on_scroll: false } });
    assert.equal(reveals(on), 1, `${key}: one entrance for the whole section`);
    assert.equal(reveals(off), 0, `${key}: still moves with the setting off`);
  }
});

test('the hero, seen the moment the page opens, never animates in', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', { section: homeSection('hero'), settings: { animations_reveal_on_scroll: true } });
  assert.doesNotMatch(html, /scroll-trigger/);
});

test('sections rise only 8px as they appear', () => {
  const from = keyframes('slideIn').steps.find((s) => s.selectors.includes('from'));
  assert.equal(decl(from.body, 'transform'), 'translateY(0.8rem)');
  const start = rulesFor(base, '.scroll-trigger.animate--slide-in').find((r) => decl(r.body, 'transform'));
  assert.equal(decl(start.body, 'transform'), 'translateY(0.8rem)');
});

// ---- Product card: the second photo fades in and out the same way ----

const HOVER_PHOTO = '.card-wrapper:hover .media.media--hover-effect > img + img';

test('product card photos never zoom', () => {
  for (const r of card.filter((r) => r.selectors?.some((s) => s.includes('media--hover-effect')))) {
    assert.equal(decl(r.body, 'transform'), null, r.selectors.join(', '));
  }
});

test('the second card photo fades in and out over the same 250ms', () => {
  assert.equal(decl(only(card, '.card-wrapper .media.media--hover-effect > img + img'), 'transition'), 'opacity 250ms ease');
  const hover = rulesFor(card, HOVER_PHOTO);
  assert.equal(hover.length, 1);
  assert.equal(decl(hover[0].body, 'opacity'), '1');
  assert.equal(decl(hover[0].body, 'transition'), null, 'a different timing on the way in');
});

test('the front photo stays underneath, so the swap never dims', () => {
  for (const r of card.filter((r) => r.selectors?.some((s) => s.includes(':hover') && s.includes('first-child')))) {
    assert.notEqual(decl(r.body, 'opacity'), '0', r.selectors.join(', '));
  }
});

test('the photo swap only happens with a real mouse, not a tap on a big tablet', () => {
  const [hover] = rulesFor(card, HOVER_PHOTO);
  const media = hover.media.join(' ');
  assert.match(media, /\(hover: hover\)/);
  assert.match(media, /\(pointer: fine\)/);
});

// ---- Drawers: the dim fades with the panel, and the panel glides on a drawer curve ----

test('the store has one strong ease-out and one drawer curve', () => {
  const root = only(base, ':root');
  assert.equal(decl(root, '--ease-out-strong'), 'cubic-bezier(0.23, 1, 0.32, 1)');
  assert.equal(decl(root, '--ease-drawer'), 'cubic-bezier(0.32, 0.72, 0, 1)');
});

test('the cart dim fades in and out with the cart', () => {
  assert.equal(decl(only(cartDrawer, '.drawer'), 'background-color'), null, 'the dim pops in on the drawer itself');
  const overlay = only(cartDrawer, '.cart-drawer__overlay');
  assert.equal(decl(overlay, 'background-color'), 'rgba(var(--color-foreground), 0.5)');
  assert.equal(decl(overlay, 'opacity'), '0');
  assert.match(decl(overlay, 'transition'), /^opacity /);
  assert.equal(decl(only(cartDrawer, '.drawer.active .cart-drawer__overlay'), 'opacity'), '1');
});

test('the cart and the phone menu glide on the drawer curve, opening a little slower than they close', () => {
  assert.equal(decl(only(cartDrawer, '.drawer__inner'), 'transition'), 'transform var(--duration-default) var(--ease-drawer)');
  assert.equal(decl(only(cartDrawer, '.drawer.active .drawer__inner'), 'transition-duration'), 'var(--duration-medium)');
  assert.equal(
    decl(only(menuDrawer, '.js details[open] > .menu-drawer'), 'transition'),
    'transform var(--duration-default) var(--ease-drawer), visibility var(--duration-default) var(--ease-drawer)'
  );
  assert.equal(decl(only(menuDrawer, '.js details[open].menu-opening > .menu-drawer'), 'transition-duration'), 'var(--duration-medium)');
});

test('the phone menu dim fades out as the menu closes', () => {
  const closed = only(menuDrawer, '.js menu-drawer > details > summary::before');
  assert.doesNotMatch(decl(closed, 'transition'), /\b0s\b/);
});

// ---- Small menus drop a short way, settling fast ----

test('menus, search and filters drop 8px on a strong ease-out', () => {
  const start = keyframes('animateMenuOpen').steps.find((s) => s.selectors.includes('0%'));
  assert.equal(decl(start.body, 'transform'), 'translateY(-0.8rem)');
  assert.equal(decl(start.body, 'animation-timing-function'), 'cubic-bezier(0.23, 1, 0.32, 1)');
  assert.equal(decl(only(base, '.js details > .header__submenu'), 'transform'), 'translateY(-0.8rem)');
});

// ---- The header slides away without making the page lay itself out again ----

test('the sticky header hides by sliding, not by moving its top edge', () => {
  assert.equal(decl(only(base, '.section-header.animate'), 'transition'), 'transform 0.15s ease-out');
  const hidden = only(base, '.shopify-section-header-hidden');
  assert.equal(decl(hidden, 'top'), null);
  assert.equal(decl(hidden, 'transform'), 'translateY(-100%)');
});
