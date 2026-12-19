import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/liquid.mjs';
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
  assert.equal(sec.settings.heading, 'Choose Your Presence');
  assert.deepEqual(
    blocksOf(sec).map((b) => [b.type, b.settings.width_label, b.settings.name, b.settings.fallback_image]),
    WIDTHS.map(([w, n]) => ['width', w, n, `regnum-width-${w}.jpg`]),
  );
}

function assertLengthGuide(sec) {
  assert.equal(sec.type, 'regnum-length-guide');
  assert.equal(sec.settings.heading, 'Find Your Length');
  assert.equal(sec.settings.note, LENGTH_NOTE);
  assert.deepEqual(
    blocksOf(sec).map((b) => [b.type, b.settings.inches, b.settings.label]),
    LENGTHS.map(([i, l]) => ['length', i, l]),
  );
}

test('homepage sections in order', () => {
  const t = readJson('templates/index.json');
  assert.deepEqual(ordered(t).map((s) => s.type), [
    'regnum-hero', 'featured-collection', 'regnum-width-tiles', 'regnum-craft', 'regnum-length-guide', 'multicolumn', 'newsletter',
  ]);
});

test('homepage hero copy and links', () => {
  const hero = ordered(readJson('templates/index.json'))[0];
  assert.deepEqual(hero.settings, {
    color_scheme: 'scheme-2',
    fallback_image: 'regnum-hero.jpg',
    eyebrow: 'The Tennis Chain',
    heading: 'Wear Your Reign.',
    text: 'Prong-set 5A cubic zirconia in gold plated and silver-tone finishes.',
    button_label_1: 'Shop the collection',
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
  assert.equal(widths.settings.color_scheme, 'scheme-1');
  assert.equal(craft.settings.color_scheme, 'scheme-2');
  assert.equal(craft.settings.heading, 'Set to catch every light.');
  assert.deepEqual(blocksOf(craft).map((b) => b.settings.text), [
    '5A cubic zirconia', 'Prong-set stones', 'Double-locking fold-over clasp', 'Gold plated or silver-tone plated finish', 'Velvet pouch included',
  ]);
  assertLengthGuide(length);
  assert.equal(length.settings.color_scheme, 'scheme-1');
});

test('homepage trust bar and newsletter', () => {
  const [, , , , , trust, news] = ordered(readJson('templates/index.json'));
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
  assert.deepEqual(t.order, ['main', 'disclosures']);
  assert.ok(!Object.values(t.sections).some((s) => s.type === 'related-products'));
  const main = t.sections.main;
  assert.equal(main.settings.color_scheme, 'scheme-1');
  const b = blocksOf(main);
  assert.deepEqual(b.map((x) => x.type), [
    'text', 'title', 'price', 'finish_swatches', 'variant_picker', 'buy_buttons', 'description', 'icon-with-text',
    'collapsible_tab', 'collapsible_tab', 'collapsible_tab', 'collapsible_tab',
  ]);
  assert.deepEqual(b[0].settings, { text: 'Tennis Chain · 5A Cubic Zirconia', text_style: 'uppercase' });
  assert.equal(b[2].settings.show_savings, true);
  assert.equal(b[4].settings.picker_type, 'button');
  assert.equal(b[5].settings.show_dynamic_checkout, true);
  assert.deepEqual(
    [b[7].settings.layout, b[7].settings.icon_1, b[7].settings.heading_1, b[7].settings.icon_2, b[7].settings.heading_2, b[7].settings.icon_3, b[7].settings.heading_3],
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
    ['text', 'REGNUM', '<p>Fine tennis chains. Designed for those who reign.</p>'],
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
  assertLengthGuide(s[2]);
});

test('footer lists the policies once, in the Legal menu', () => {
  assert.equal(readJson('sections/footer-group.json').sections.footer.settings.show_policy, false);
});
