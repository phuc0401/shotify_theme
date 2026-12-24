import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, ROOT } from './helpers/liquid.mjs';
import { readJson } from './helpers/json.mjs';

const ordered = (tpl) => tpl.order.map((id) => tpl.sections[id]);
const blocksOf = (sec) => (sec.block_order || []).map((id) => sec.blocks[id]);
const schema = (name) => JSON.parse(read(`sections/${name}.liquid`).split('{% schema %}')[1].split('{% endschema %}')[0]);

const WIDTHS = [
  ['3mm', 'Subtle'],
  ['4mm', 'Classic'],
  ['5mm', 'Signature'],
  ['6mm', 'Statement'],
];
const LENGTHS = [
  [16, 'Choker'],
  [18, 'Collar'],
  [20, 'Collarbone'],
  [22, 'Classic'],
  [24, 'Upper chest'],
];
const LENGTH_NOTE = '<p>Most men choose 20" or 22". Going wider? Go a little longer: 3mm sits well at 18", 6mm at 24".</p>';

function assertWidthTiles(sec) {
  assert.equal(sec.type, 'regnum-width-tiles');
  assert.deepEqual(
    [sec.settings.heading, sec.settings.subheading, sec.settings.color_scheme],
    ['Four widths', 'Shown enlarged, so you can see every prong.', 'scheme-2'],
  );
  assert.deepEqual(
    blocksOf(sec).map((b) => [b.type, b.settings.width_label, b.settings.name, b.settings.fallback_image]),
    WIDTHS.map(([w, n]) => ['width', w, n, `regnum-width-${w}.jpg`]),
  );
}

function assertLengthGuide(sec) {
  assert.equal(sec.type, 'regnum-length-guide');
  assert.equal(sec.settings.heading, 'Find your length');
  assert.equal(sec.settings.note, LENGTH_NOTE);
  assert.deepEqual(
    blocksOf(sec).map((b) => [b.type, b.settings.inches, b.settings.label]),
    LENGTHS.map(([i, l]) => ['length', i, l]),
  );
}

test('homepage sections in order', () => {
  const t = readJson('templates/index.json');
  assert.deepEqual(ordered(t).map((s) => s.type), [
    'regnum-hero', 'featured-collection', 'regnum-width-tiles', 'regnum-craft', 'regnum-length-guide',
    'regnum-image-grid', 'regnum-image-grid', 'regnum-image-grid', 'apps', 'regnum-specs', 'collapsible-content', 'rich-text',
    'multicolumn', 'newsletter',
  ]);
  assert.deepEqual(t.order.slice(5, 12), ['size_worn', 'details', 'worn', 'reviews', 'specs', 'faq', 'faq_link']);
});

test('homepage hero copy and links', () => {
  const hero = ordered(readJson('templates/index.json'))[0];
  assert.deepEqual(hero.settings, {
    color_scheme: 'scheme-2',
    fallback_image: 'regnum-hero.jpg',
    heading: 'One line of light.',
    text: 'Prong-set cubic zirconia, 3mm to 6mm wide, gold plated or silver-tone.',
    button_label_1: 'Shop the chains',
    button_link_1: '/collections/all',
    button_label_2: 'Find your size',
    button_link_2: '/pages/size-guide',
  });
});

test('homepage shop by finish', () => {
  const fc = ordered(readJson('templates/index.json'))[1];
  const s = fc.settings;
  assert.equal(s.color_scheme, 'scheme-1');
  assert.equal(s.title, 'Shop by Finish');
  assert.equal(s.description, '<p>Two finishes · four widths · five lengths</p>');
  assert.equal(s.collection, 'tennis-chains');
  assert.equal(s.products_to_show, 2);
  assert.equal(s.columns_desktop, 2);
  assert.equal(s.image_ratio, 'square');
  assert.equal(s.show_secondary_image, true);
  assert.equal(s.show_view_all, false);
});

test('homepage width tiles, craft and length guide', () => {
  const [, , widths, craft, length] = ordered(readJson('templates/index.json'));
  assertWidthTiles(widths);
  assert.deepEqual(
    [widths.settings.link_label, widths.settings.link_url, widths.settings.spacing_top, widths.settings.spacing_bottom],
    ['Compare widths in the size guide', '/pages/size-guide', '144', '144'],
  );
  assert.equal(craft.settings.color_scheme, 'scheme-2');
  assert.equal(craft.settings.heading, 'Set to catch every light.');
  assert.deepEqual(blocksOf(craft).map((b) => b.settings.text), [
    '5A cubic zirconia', 'Prong-set stones', 'Double-locking fold-over clasp', 'Gold plated or silver-tone plated finish', 'Velvet pouch included',
  ]);
  assertLengthGuide(length);
  assert.equal(length.settings.color_scheme, 'scheme-1');
  assert.deepEqual([length.settings.spacing_top, length.settings.spacing_bottom], ['72', '24']);
});

test('homepage trust bar and newsletter', () => {
  const { trust, newsletter: news } = readJson('templates/index.json').sections;
  assert.equal(trust.settings.color_scheme, 'scheme-2');
  assert.equal(trust.settings.columns_desktop, 4);
  assert.equal(trust.settings.title, '');
  assert.deepEqual(blocksOf(trust).map((b) => [b.settings.title, b.settings.text]), [
    ['Free US Shipping', '<p>Contiguous U.S., with tracking</p>'],
    ['Quality Promise', '<p>Free replacement if it arrives damaged</p>'],
    ['Velvet Pouch Included', '<p>Ready to gift</p>'],
    ['Secure Checkout', '<p>Encrypted payment</p>'],
  ]);
  assert.ok(blocksOf(trust).every((b) => !b.settings.image));
  assert.equal(news.settings.color_scheme, 'scheme-2'); // one noir band with the trust bar and footer
  const nb = blocksOf(news);
  assert.deepEqual(nb.map((b) => b.type), ['heading', 'paragraph', 'email_form']);
  assert.equal(nb[0].settings.heading, 'Join the Court');
  assert.equal(nb[1].settings.text, '<p>Private offers and new arrivals, first.</p>');
});

test('product page block order and settings', () => {
  const t = readJson('templates/product.json');
  assert.deepEqual(t.order, ['main', 'disclosures', 'reviews']);
  assert.deepEqual([t.sections.reviews.type, t.sections.reviews.settings.color_scheme], ['regnum-reviews', 'scheme-1']);
  assert.ok(!Object.values(t.sections).some((s) => s.type === 'related-products'));
  const main = t.sections.main;
  assert.equal(main.settings.color_scheme, 'scheme-1');
  const b = blocksOf(main);
  assert.deepEqual(b.map((x) => x.type), [
    'text', 'title', 'review_stars', 'price', 'finish_swatches', 'variant_picker', 'buy_buttons', 'description', 'icon-with-text',
    'collapsible_tab', 'collapsible_tab', 'collapsible_tab', 'collapsible_tab',
  ]);
  assert.deepEqual(b[0].settings, { text: 'Tennis Chain · 5A Cubic Zirconia', text_style: 'uppercase' });
  const only = (type) => b.find((x) => x.type === type).settings;
  assert.equal(only('price').show_savings, true);
  assert.equal(only('variant_picker').picker_type, 'button');
  assert.equal(only('buy_buttons').show_dynamic_checkout, true);
  const perks = only('icon-with-text');
  assert.deepEqual(
    [perks.layout, perks.icon_1, perks.heading_1, perks.icon_2, perks.heading_2, perks.icon_3, perks.heading_3],
    ['horizontal', 'truck', 'Free US Shipping', 'check_mark', 'Quality Promise · Free replacement', 'box', 'Velvet Pouch Included'],
  );
});

test('product accordions copy', () => {
  const tabs = blocksOf(readJson('templates/product.json').sections.main).filter((x) => x.type === 'collapsible_tab');
  assert.deepEqual(tabs.map((x) => [x.settings.heading, x.settings.icon]), [
    ['Details', 'clipboard'], ['Care', 'heart'], ['Size guide', 'ruler'], ['Shipping & returns', 'truck'],
  ]);
  assert.equal(tabs[0].settings.content,
    '<ul><li>1-row tennis chain, 3mm to 6mm wide</li><li>5A cubic zirconia, prong-set</li><li>Double-locking fold-over clasp</li><li>Copper base with gold plating (Gold Plated) or silver-tone plating (Silver Tone)</li><li>Arrives in a velvet pouch</li></ul>');
  assert.equal(tabs[1].settings.content,
    '<p>Keep it dry: take it off before you shower, swim or train. Keep perfume and lotion away from the stones. Wipe with a soft, dry cloth and store it in its pouch.</p>');
  assert.equal(tabs[2].settings.content,
    '<p>Widths: 3mm Subtle · 4mm Classic · 5mm Signature · 6mm Statement. Lengths: 16" choker to 24" upper chest. Most men choose 20" or 22".</p><p>Sizes can\'t be exchanged, so check the <a href="/pages/size-guide">full size guide</a> before you order.</p>');
  assert.equal(tabs[3].settings.content,
    '<p>Free shipping within the contiguous U.S. Delivered in 10–15 business days, with tracking.</p><p>Quality Promise: if your chain arrives damaged, defective or not what you ordered, email us within 30 days of delivery with a photo and we\'ll send a free replacement or a full refund. Nothing to send back.</p><p>We don\'t accept returns or exchanges for a change of mind or a size chosen by mistake.</p>');
});

test('product icons are valid schema options', () => {
  const blocks = schema('main-product').blocks;
  const opts = (type, id) => blocks.find((x) => x.type === type).settings.find((s) => s.id === id).options.map((o) => o.value);
  const b = blocksOf(readJson('templates/product.json').sections.main);
  const iwt = b.find((x) => x.type === 'icon-with-text').settings;
  for (const k of ['icon_1', 'icon_2', 'icon_3']) assert.ok(opts('icon-with-text', k).includes(iwt[k]), iwt[k]);
  for (const t of b.filter((x) => x.type === 'collapsible_tab')) assert.ok(opts('collapsible_tab', 'icon').includes(t.settings.icon), t.settings.icon);
});

test('header group: gold announcement and noir header', () => {
  const g = readJson('sections/header-group.json');
  const bar = g.sections['announcement-bar'];
  assert.equal(bar.settings.color_scheme, 'scheme-3');
  assert.deepEqual(blocksOf(bar).map((b) => b.settings.text), ['Launch Offer · Up to 25% off · Free US Shipping']);
  const h = g.sections.header.settings;
  assert.deepEqual([h.color_scheme, h.menu_color_scheme, h.logo_position, h.menu, h.sticky_header_type], ['scheme-2', 'scheme-2', 'middle-center', 'main-menu', 'on-scroll-up']);
});

test('footer group', () => {
  const f = readJson('sections/footer-group.json').sections.footer;
  assert.equal(f.settings.color_scheme, 'scheme-2');
  assert.equal(f.settings.newsletter_enable, false);
  assert.deepEqual(blocksOf(f).map((b) => [b.type, b.settings.heading, b.settings.subtext ?? b.settings.menu]), [
    ['text', 'REXHELM', '<p>Fine tennis chains. Designed for those who reign.</p>'],
    ['link_list', 'Shop', 'footer-shop'],
    ['link_list', 'Help', 'footer-help'],
    ['link_list', 'Legal', 'footer-legal'],
  ]);
});

test('size guide page', () => {
  const t = readJson('templates/page.size-guide.json');
  const s = ordered(t);
  assert.deepEqual(s.map((x) => x.type), ['main-page', 'regnum-width-tiles', 'regnum-length-guide']);
  assertWidthTiles(s[1]);
  assert.ok(!s[1].settings.link_label, 'no link to the page it is on');
  assertLengthGuide(s[2]);
});

test('footer columns fill themselves until their menus exist', () => {
  const f = readJson('sections/footer-group.json').sections.footer;
  assert.deepEqual(blocksOf(f).filter((b) => b.type === 'link_list').map((b) => b.settings.fallback_links), ['shop', 'help', 'legal']);
});

test('footer lists the policies once, in the Legal menu', () => {
  assert.equal(readJson('sections/footer-group.json').sections.footer.settings.show_policy, false);
});

// ---------- Sections after "Find Your Length" ----------
const home = () => readJson('templates/index.json').sections;
const RATIO_PX = { wide: [900, 750], square: [1500, 1500], portrait: [1200, 1500] };

function jpegSize(path) {
  const b = readFileSync(path);
  assert.ok(b[0] === 0xff && b[1] === 0xd8, `${path} is a JPEG`);
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const marker = b[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    }
    i += 2 + len;
  }
  throw new Error(`no frame header in ${path}`);
}

test('homepage: every size, worn', () => {
  const s = home().size_worn;
  assert.equal(s.type, 'regnum-image-grid');
  assert.deepEqual(
    [s.settings.color_scheme, s.settings.heading, s.settings.text, s.settings.columns_desktop, s.settings.image_ratio, s.settings.link_label, s.settings.link_url],
    ['scheme-1', 'Each width, worn', 'Each width shown at one length. All four come in 16" to 24".', '4', 'wide', 'Read the size guide', '/pages/size-guide'],
  );
  assert.deepEqual([s.settings.spacing_top, s.settings.spacing_bottom], ['24', '72']);
  assert.deepEqual(
    blocksOf(s).map((b) => [b.type, b.settings.title, b.settings.subtitle, b.settings.fallback_image]),
    [
      ['item', '3mm at 18"', 'Subtle', 'regnum-size-3mm-18.jpg'],
      ['item', '4mm at 20"', 'Classic', 'regnum-size-4mm-20.jpg'],
      ['item', '5mm at 22"', 'Signature', 'regnum-size-5mm-22.jpg'],
      ['item', '6mm at 24"', 'Statement', 'regnum-size-6mm-24.jpg'],
    ],
  );
});

test('homepage: the details that matter', () => {
  const s = home().details;
  assert.equal(s.type, 'regnum-image-grid');
  assert.deepEqual(
    [s.settings.color_scheme, s.settings.heading, s.settings.text, s.settings.columns_desktop, s.settings.image_ratio],
    ['scheme-2', 'The Details That Matter', 'What to look for in a tennis chain, and how ours is made.', '3', 'square'],
  );
  assert.deepEqual(
    blocksOf(s).map((b) => [b.settings.title, b.settings.text, b.settings.fallback_image]),
    [
      ['Prong-set, never glued', 'Every stone sits in its own metal prongs. Glued stones can loosen and fall out.', 'regnum-detail-prongs.jpg'],
      ['A clasp that locks twice', 'A box clasp plus a fold-over safety latch: two locks, not one.', 'regnum-detail-clasp.jpg'],
      ['Cubic zirconia, not acrylic', '5A-grade cubic zirconia, cut to catch the light. Gold plated or silver-tone, over a copper base.', 'regnum-detail-finish.jpg'],
    ],
  );
});

test('homepage: worn your way', () => {
  const s = home().worn;
  assert.equal(s.type, 'regnum-image-grid');
  assert.deepEqual(
    [s.settings.color_scheme, s.settings.heading, s.settings.text, s.settings.columns_desktop, s.settings.image_ratio],
    ['scheme-1', 'Worn Your Way', 'Layer two or three, in one finish or both.', '4', 'portrait'],
  );
  const items = blocksOf(s);
  assert.deepEqual(items.map((b) => b.settings.fallback_image), ['regnum-worn-1.jpg', 'regnum-worn-2.jpg', 'regnum-worn-3.jpg', 'regnum-worn-4.jpg']);
  for (const b of items) assert.ok(b.settings.alt?.trim().length > 10, `alt for ${b.settings.fallback_image}`);
});

// The reviews slot may only ever hold blocks from an installed review app, never typed-in review content.
const reviewSlotOk = (s) => (s.block_order ?? []).every((id) => String(s.blocks?.[id]?.type ?? '').startsWith('shopify://apps/'));

test('homepage: apps section reserved for real reviews', () => {
  const s = home().reviews;
  assert.equal(s.type, 'apps');
  assert.ok(reviewSlotOk(s), 'only blocks from an installed review app');
});

test('reviews slot accepts a review app block, not typed-in content', () => {
  const withApp = { type: 'apps', blocks: { j: { type: 'shopify://apps/judge-me-reviews/blocks/review_widget/1', settings: {} } }, block_order: ['j'] };
  const withText = { type: 'apps', blocks: { t: { type: 'text', settings: { text: 'Great chain!' } } }, block_order: ['t'] };
  assert.ok(reviewSlotOk(withApp), 'app block allowed');
  assert.ok(!reviewSlotOk(withText), 'typed-in block rejected');
});

test('homepage: the specs', () => {
  const s = home().specs;
  assert.equal(s.type, 'regnum-specs');
  assert.deepEqual([s.settings.color_scheme, s.settings.heading, s.settings.text], ['scheme-1', 'The Specs', 'Everything in one place.']);
  assert.deepEqual(blocksOf(s).map((b) => [b.type, b.settings.label, b.settings.value]), [
    ['row', 'Style', '1-row tennis chain'],
    ['row', 'Stones', '5A cubic zirconia, prong-set'],
    ['row', 'Base metal', 'Copper'],
    ['row', 'Finish', 'Gold plated · Silver-tone plated'],
    ['row', 'Clasp', 'Double-locking fold-over box clasp'],
    ['row', 'Widths', '3mm · 4mm · 5mm · 6mm'],
    ['row', 'Lengths', '16" · 18" · 20" · 22" · 24"'],
    ['row', 'Comes in', 'Velvet pouch'],
    ['row', 'Quality check', 'Checked before packing'],
  ]);
});

test('homepage: questions, answered', () => {
  const s = home().faq;
  assert.equal(s.type, 'collapsible-content');
  assert.deepEqual(
    [s.settings.caption, s.settings.heading, s.settings.heading_size, s.settings.layout, s.settings.color_scheme, s.settings.open_first_collapsible_row],
    ['', 'Questions, Answered', 'h2', 'none', 'scheme-1', true],
  );
  const rows = blocksOf(s);
  assert.deepEqual(rows.map((b) => b.settings.heading), [
    'What are the stones?',
    'Are the stones glued in?',
    'Will the color last?',
    'Which width and length should I choose?',
    'How long does delivery take?',
    'What if my chain arrives damaged?',
  ]);
  assert.ok(rows.every((b) => b.type === 'collapsible_row' && b.settings.icon === 'none'));
  const all = rows.map((b) => b.settings.row_content).join(' ');
  for (const fact of ['5A-grade cubic zirconia', 'prong', '10–15 business days', 'within 30 days of delivery', "can't be exchanged", 'href="/pages/size-guide"']) {
    assert.ok(all.includes(fact), fact);
  }
  const damaged = rows.find((b) => b.settings.heading === 'What if my chain arrives damaged?').settings.row_content;
  for (const fact of ['damaged, defective or not what you ordered', 'href="/pages/contact"']) {
    assert.ok(damaged.includes(fact), `damaged answer: ${fact}`);
  }
  const link = home().faq_link;
  assert.equal(link.type, 'rich-text');
  assert.deepEqual(blocksOf(link).map((b) => [b.type, b.settings.button_label, b.settings.button_link, b.settings.button_style_secondary]), [
    ['button', 'All questions', '/pages/faq', true],
  ]);
  assert.equal(link.settings.padding_top, 0);
});

test('other bundled photos and the product photos are large enough for sharp screens', () => {
  const sizes = { 'assets/regnum-hero.jpg': [2000, 2000], 'assets/regnum-craft.jpg': [1350, 900] };
  for (const mm of [3, 4, 5, 6]) sizes[`assets/regnum-width-${mm}mm.jpg`] = [800, 400];
  for (const f of ['gold-1-flatlay', 'gold-2-model', 'silver-1-flatlay', 'silver-2-model', 'lifestyle', 'detail-clasp', 'detail-stones']) {
    sizes[`media/products/${f}.jpg`] = [2000, 2000];
  }
  for (const [file, size] of Object.entries(sizes)) assert.deepEqual(jpegSize(join(ROOT, file)), size, file);
});

test('homepage grid images are bundled at their section\'s pixel size', () => {
  for (const id of ['size_worn', 'details', 'worn']) {
    const s = home()[id];
    for (const b of blocksOf(s)) {
      const file = join(ROOT, 'assets', b.settings.fallback_image);
      assert.ok(existsSync(file), `${b.settings.fallback_image} exists`);
      assert.deepEqual(jpegSize(file), RATIO_PX[s.settings.image_ratio], b.settings.fallback_image);
    }
  }
});
