// Judge.me on the product page: the theme carries the app's own Liquid code, the app fills it in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, renderFile } from './helpers/liquid.mjs';

const SECTION = 'sections/regnum-reviews.liquid';
const STARS = 'snippets/regnum-review-stars.liquid';
const product = (judgeme) => ({ id: 41001, title: 'Gold "Plated" Chain', metafields: { judgeme } });
const ctx = (judgeme, shopJudgeme) => ({
  product: product(judgeme),
  shop: { metafields: { judgeme: shopJudgeme } },
  section: { id: 's', settings: { color_scheme: 'scheme-1' } },
});
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '').trim();

test('review box carries the ids Judge.me looks for', async () => {
  const html = await renderFile(SECTION, ctx());
  for (const s of [
    "id='judgeme_product_reviews'", "class='jdgm-widget jdgm-review-widget'", "data-id='41001'", "data-product-id='41001'",
    "data-widget='review'", "data-auto-install='false'", "data-entry-point='review_widget.js'", "data-entry-key='review-widget/main.js'",
    "data-product-title='Gold &#34;Plated&#34; Chain'", "data-shop-reviews-count='0'",
  ]) assert.ok(html.includes(s), s);
  assert.equal(html.match(/judgeme_product_reviews/g).length, 1);
});

test('without the app the page shows no review heading, stars or numbers', async () => {
  assert.equal(text(await renderFile(SECTION, ctx())), '');
  assert.equal(text(await renderFile(STARS, ctx())), '');
  assert.match(await renderFile(STARS, ctx()), /<div class='jdgm-widget jdgm-preview-badge' data-id='41001'><\/div>/);
  assert.match(await renderFile(SECTION, ctx()), /data-entry-key='review-widget\/main\.js'><\/div>/);
});

test('review data from the app reaches the page', async () => {
  const html = await renderFile(SECTION, ctx({ review_widget_data: '{"n":2}', widget: '<p>older widget markup</p>' }, { shop_reviews_count: 2 }));
  assert.ok(html.includes('jdgm.data.reviewWidget[41001] = {"n":2}</script>'));
  assert.match(html, /<div class='jdgm-legacy-widget-content' style='display: none;'><p>older widget markup<\/p><\/div>/);
  assert.ok(html.includes("data-shop-reviews-count='2'"));
  assert.ok((await renderFile(STARS, ctx({ badge: '<i>badge</i>' }))).includes("data-id='41001'><i>badge</i></div>"));
});

test('review pieces are offered in the theme editor under clear names', () => {
  const schema = (f) => JSON.parse(read(f).split('{% schema %}')[1].split('{% endschema %}')[0]);
  const s = schema(SECTION);
  assert.equal(s.name, 'Reviews (Judge.me)');
  assert.deepEqual(s.enabled_on, { templates: ['product'] });
  assert.ok(s.settings.some((x) => x.id === 'color_scheme') && s.presets.length === 1);
  const block = schema('sections/main-product.liquid').blocks.find((b) => b.type === 'review_stars');
  assert.deepEqual([block.name, block.limit], ['Stars (Judge.me)', 1]);
  assert.match(read('sections/main-product.liquid'), /when 'review_stars' -%}\s*<div class="regnum-stars" {{ block\.shopify_attributes }}>\s*{%- render 'regnum-review-stars', product: product -%}/);
});

test('empty review pieces take no space', () => {
  const css = read('assets/regnum.css').replace(/\r/g, '');
  assert.match(css, /\.product__info-container > \.regnum-stars \{\n  margin: 0;/);
  assert.match(css, /\.regnum-reviews \.jdgm-review-widget:not\(:empty\) \{\n  padding-block: /);
});
