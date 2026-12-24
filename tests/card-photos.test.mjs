// Product cards must tell the browser how wide their photo really is: the browser picks the
// file from that number, and a number that is too small gives a stretched, blurry photo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';
import { readJson } from './helpers/json.mjs';

const PAGE_WIDTH = 1200;
const photo = (src) => ({ src, width: 2000, height: 2000, aspect_ratio: 1, alt: src });
const product = {
  title: 'Chain', url: '/products/chain', price: 5793, compare_at_price: 7793, available: true, variants: [],
  featured_media: photo('/front.jpg'), media: [photo('/front.jpg'), photo('/hover.jpg')],
  selected_or_first_available_variant: {},
};
const settings = { page_width: PAGE_WIDTH, card_style: 'standard', card_color_scheme: 'scheme-4' };

const sizesOf = (html) => [...html.matchAll(/<img\s[^>]*?\ssizes="([^"]+)"/g)].map((m) => m[1]);

// The width in CSS pixels a `sizes` attribute declares for a screen, as the browser reads it.
function declared(sizes, screen) {
  for (const part of sizes.split(/,(?![^(]*\))/).map((s) => s.trim())) {
    const [, min, length] = part.match(/^(?:\(min-width: ([\d.]+)px\) )?(.+)$/);
    if (min && screen < Number(min)) continue;
    const js = length.replace(/calc/g, '').replace(/([\d.]+)vw/g, (_, n) => `${(Number(n) * screen) / 100}`).replace(/px/g, '');
    assert.match(js, /^[\d.()\s/*+-]+$/, length);
    return Function(`return ${js}`)();
  }
  throw new Error(`no size for ${screen}`);
}

// The width the grid really gives a card (page-width and grid rules in base.css).
function shown(screen, columnsDesktop, columnsMobile) {
  const columns = screen >= 990 ? columnsDesktop : columnsMobile;
  const content = screen >= 750 ? Math.min(screen, PAGE_WIDTH) - 100 : screen - 30;
  const gap = screen >= 750 ? 8 : 4;
  return (content - gap * (columns - 1)) / columns;
}

function assertFits(sizes, columnsDesktop, columnsMobile) {
  for (const screen of [360, 390, 600, 749, 750, 820, 989, 990, 1100, 1200, 1536, 1920]) {
    const real = shown(screen, columnsDesktop, columnsMobile);
    const told = declared(sizes, screen);
    assert.ok(told >= real - 0.5 && told <= real * 1.06, `${screen}px screen: card is ${real}px, photo says ${told}px`);
  }
}

test('homepage product photos declare the width they are shown at', async () => {
  const s = readJson('templates/index.json').sections.shop_by_finish.settings;
  assert.deepEqual([s.columns_desktop, s.columns_mobile, s.full_width], [2, '1', false]);
  const section = { id: 'main', settings: { ...s, collection: { products: [product, product], all_products_count: 2 } } };
  const sizes = sizesOf(await renderFile('sections/featured-collection.liquid', { section, settings }));
  assert.equal(sizes.length, 2, 'one photo per product: the hover photo is off on the dark homepage');
  for (const v of sizes) assertFits(v, 2, 1);
});

test('product card photos follow the number of columns', async () => {
  for (const [columns_desktop, columns_mobile] of [[1, '1'], [2, '2'], [3, '1'], [4, '2'], [5, '2']]) {
    const html = await renderFile('snippets/card-product.liquid', {
      card_product: product, show_secondary_image: true, columns_desktop, columns_mobile, settings,
    });
    const sizes = sizesOf(html);
    assert.equal(sizes.length, 2);
    for (const v of sizes) assertFits(v, columns_desktop, Number(columns_mobile));
  }
});

test('without columns a product card assumes 4 on desktop, 3 on tablets and 2 on phones', async () => {
  const [sizes] = sizesOf(await renderFile('snippets/card-product.liquid', { card_product: product, settings }));
  assert.equal(declared(sizes, 1536), 275);
  assert.equal(declared(sizes, 850), 250);
  assert.equal(declared(sizes, 390), 180);
});

test('every product grid passes its columns to the cards', () => {
  for (const name of ['featured-collection', 'main-collection-product-grid', 'main-search', 'related-products']) {
    const calls = [...read(`sections/${name}.liquid`).matchAll(/render 'card-product',([^%]+)%}/g)].map((m) => m[1]);
    const real = calls.filter((c) => c.includes('card_product:'));
    assert.equal(real.length, 1, name);
    assert.ok(real[0].includes('columns_desktop: section.settings.columns_desktop'), name);
    assert.ok(real[0].includes('columns_mobile: section.settings.columns_mobile'), name);
  }
});

test('there is a file close to the size each screen needs, so phones do not download the original', async () => {
  const s = readJson('templates/index.json').sections.shop_by_finish.settings;
  const html = await renderFile('snippets/card-product.liquid', {
    card_product: product, show_secondary_image: true, columns_desktop: s.columns_desktop, columns_mobile: s.columns_mobile, settings,
  });
  const srcsets = [...html.matchAll(/srcset="([^"]+)"/g)].map((m) => [...m[1].matchAll(/ (\d+)w/g)].map((w) => Number(w[1])));
  assert.equal(srcsets.length, 2);
  const [sizes] = sizesOf(html);
  for (const [screen, density] of [[1536, 1.25], [1920, 1], [1440, 2], [820, 2], [390, 3], [360, 3]]) {
    const needed = declared(sizes, screen) * density;
    for (const widths of srcsets) {
      const file = widths.find((w) => w >= needed);
      assert.ok(file && file <= needed * 1.35, `${screen}px at ${density}x needs ${needed}px, smallest file that fits is ${file}px`);
    }
  }
});
