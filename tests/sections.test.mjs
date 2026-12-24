import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderFile, read, ROOT } from './helpers/liquid.mjs';
import { cssRules, decl } from './helpers/css.mjs';

const sec = (settings, blocks = []) => ({
  section: {
    id: 'sec1',
    settings: { color_scheme: 'scheme-2', ...settings },
    blocks: blocks.map((b, i) => ({ id: `b${i}`, shopify_attributes: '', ...b })),
  },
});

const WIDTHS = [
  ['3mm', 'Subtle'],
  ['4mm', 'Classic'],
  ['5mm', 'Signature'],
  ['6mm', 'Statement'],
];
const widthBlocks = () =>
  WIDTHS.map(([w, name]) => ({
    type: 'width',
    settings: { width_label: w, name, image: null, fallback_image: `regnum-width-${w}.jpg` },
  }));

const lengthBlocks = (inches) =>
  inches.map((n) => ({ type: 'length', settings: { inches: n, label: `Label ${n}` } }));

test('hero uses the bundled image when none is picked', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ image: null, fallback_image: 'regnum-hero.jpg', heading: 'One line of light.' }));
  assert.ok(html.includes('/assets/regnum-hero.jpg'));
  assert.ok(html.includes('One line of light.'));
  assert.ok(!html.includes('placeholder'));
  assert.ok(html.includes('color-scheme-2'));
});

test('hero: one button to shop, then a text link to the size guide', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ fallback_image: 'regnum-hero.jpg', heading: 'One line of light.', button_label_1: 'Shop the chains', button_link_1: '/collections/all', button_label_2: 'Find your size', button_link_2: '/pages/size-guide' }));
  assert.equal((html.match(/class="button"/g) || []).length, 1);
  assert.match(html, /<a class="button" href="\/collections\/all">Shop the chains<\/a>/);
  assert.match(html, /<a class="regnum-link" href="\/pages\/size-guide">Find your size<\/a>/);
  assert.ok(!html.includes('button--secondary'));
});

test('hero photo is fetched for the full width of the screen', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ image: null, fallback_image: 'regnum-hero.jpg' }));
  assert.match(html, /sizes="100vw"/);
});

test('hero heading wraps instead of overflowing', () => {
  assert.match(read('assets/regnum.css'), /\.regnum-hero__heading \{[^}]*overflow-wrap: break-word;/);
});

test('hero prefers the picked image', async () => {
  const html = await renderFile(
    'sections/regnum-hero.liquid',
    sec({ image: { src: 'https://cdn/x.jpg', alt: 'x', width: 1000, height: 1000 }, fallback_image: 'regnum-hero.jpg' }),
  );
  assert.ok(html.includes('https://cdn/x.jpg'));
  assert.ok(!html.includes('/assets/regnum-hero.jpg'));
});

test('hero buttons render only when labelled', async () => {
  const html = await renderFile(
    'sections/regnum-hero.liquid',
    sec({ fallback_image: 'regnum-hero.jpg', button_label_1: 'Shop the collection', button_link_1: '/collections/all', button_label_2: '', button_link_2: '/pages/size-guide' }),
  );
  assert.ok(html.includes('href="/collections/all"'));
  assert.ok(!html.includes('/pages/size-guide'));
});

test('width tiles render name, label and fallback per block', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'Four widths' }, widthBlocks()));
  for (const s of ['3mm', 'Subtle', '6mm', 'Statement', '/assets/regnum-width-3mm.jpg', 'Four widths']) {
    assert.ok(html.includes(s), s);
  }
  assert.ok(!html.includes('placeholder'));
});

test('loupe band: one row per width, the measurement beside its photo', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'Four widths', subheading: 'Shown enlarged, so you can see every prong.' }, widthBlocks()));
  assert.equal((html.match(/class="regnum-widths__row"/g) || []).length, 4);
  assert.match(html, /<li class="regnum-widths__row"[^>]*>\s*<div class="regnum-widths__measure">\s*<p class="regnum-widths__label">3mm<\/p>\s*<p class="regnum-widths__name">Subtle<\/p>\s*<\/div>\s*<div class="regnum-widths__media">/);
  assert.ok(html.includes('<p class="regnum-section__lede">Shown enlarged, so you can see every prong.</p>'));
  assert.doesNotMatch(html.split('regnum-widths__list')[1].split('</ul>')[0], /<a\b/, 'rows are not links');
});

test('loupe band link renders only with both label and url', async () => {
  const both = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'H', link_label: 'Compare widths in the size guide', link_url: '/pages/size-guide' }, widthBlocks()));
  assert.match(both, /<a class="regnum-link" href="\/pages\/size-guide">Compare widths in the size guide<\/a>/);
  const labelOnly = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'H', link_label: 'Compare', link_url: '' }, widthBlocks()));
  assert.ok(!labelOnly.includes('regnum-link'));
});

test('a width row without a name shows only the measurement', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'H' }, [{ type: 'width', settings: { width_label: '7mm', name: '', image: null, fallback_image: 'regnum-width-6mm.jpg' } }]));
  assert.ok(html.includes('7mm'));
  assert.ok(!html.includes('regnum-widths__name'));
  assert.match(html, /alt="7mm tennis chain"/, 'no dangling comma in the alt text');
});

test('the length guide text uses the same lede as the other sections', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'H', subheading: 'Measure where it sits.' }, lengthBlocks([16, 24])));
  assert.match(html, /<p class="regnum-section__lede">Measure where it sits\.<\/p>/);
  assert.doesNotMatch(read('assets/regnum.css'), /regnum-section__sub\b/);
});

test('loupe band rows: a measurement column and a 2:1 photo column', () => {
  const rules = cssRules(read('assets/regnum.css'));
  const at = (sel, media, prop) => rules.filter((r) => r.selectors?.includes(sel) && r.media.join() === media).map((r) => decl(r.body, prop)).filter(Boolean).at(-1);
  assert.equal(at('.regnum-widths__row', '@media screen and (min-width: 990px)', 'grid-template-columns'), '24rem minmax(0, 72rem)');
  assert.equal(at('.regnum-widths__media', '', 'aspect-ratio'), '2 / 1');
  assert.equal(at('.regnum-widths__row', '', 'border-top'), '1px solid rgba(var(--color-foreground), 0.15)');
});

test('width tile fallback images are 2:1 strips', async () => {
  const html = await renderFile('sections/regnum-width-tiles.liquid', sec({ heading: 'Choose Your Presence' }, widthBlocks()));
  assert.match(html, /regnum-width-3mm\.jpg"[^>]*width="800"[^>]*height="400"/);
});

test('length guide draws one arc per length', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'Find Your Length' }, lengthBlocks([16, 18, 20, 22, 24])));
  assert.equal((html.match(/class="regnum-arc"/g) || []).length, 5);
  assert.ok(html.includes('data-length="24"'));
  assert.ok(html.includes('24&quot;') || html.includes('24"'));
  assert.ok(html.includes('Label 24'));
});

test('length guide arcs sit lower as inches grow', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'Find Your Length' }, lengthBlocks([16, 24])));
  const depth = (n) => {
    const d = html.match(new RegExp(`<path class="regnum-arc" data-length="${n}" d="([^"]+)"`))[1];
    return Math.max(...d.match(/-?\d+(\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1));
  };
  assert.ok(depth(24) > depth(16));
});

test('length guide lists each length as a plain row', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'Find your length' }, lengthBlocks([16, 18, 20, 22, 24])));
  assert.equal((html.match(/class="regnum-length__row"/g) || []).length, 5);
  assert.match(html, /<li class="regnum-length__row"[^>]*>\s*<span class="regnum-length__inches">16"<\/span>\s*<span class="regnum-length__label">Label 16<\/span>/);
  assert.ok(!html.includes('regnum-length__tile'));
});

test('length diagram is a line drawing: no filled body, black arcs', () => {
  const css = read('assets/regnum.css');
  assert.match(css, /\.regnum-length__body \{[^}]*fill: none;/);
  assert.match(css, /\.regnum-arc \{[^}]*stroke: rgb\(var\(--color-foreground\)\);/);
  assert.doesNotMatch(css, /regnum-length__tile/);
});

test('craft lists features and falls back', async () => {
  const html = await renderFile(
    'sections/regnum-craft.liquid',
    sec({ heading: 'Set to catch every light.', image: null, fallback_image: 'regnum-craft.jpg' }, [{ type: 'feature', settings: { text: 'Prong-set stones' } }]),
  );
  assert.ok(html.includes('Prong-set stones'));
  assert.ok(html.includes('/assets/regnum-craft.jpg'));
  assert.match(html, /<img[^>]*width="1350"[^>]*height="900"/);
  assert.match(read('assets/regnum.css'), /\.regnum-craft__img \{[^}]*aspect-ratio: 3 \/ 2;/);
});

test('each section schema parses and has a preset', () => {
  for (const name of ['regnum-hero', 'regnum-width-tiles', 'regnum-craft', 'regnum-length-guide', 'regnum-image-grid', 'regnum-specs']) {
    const src = read(`sections/${name}.liquid`);
    const schema = JSON.parse(src.split('{% schema %}')[1].split('{% endschema %}')[0]);
    assert.ok(schema.presets?.length >= 1, name);
    assert.ok(schema.settings.some((s) => s.id === 'color_scheme'), `${name} color_scheme`);
  }
});

test('hero alt text describes the photo: four gold chains', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ image: null, fallback_image: 'regnum-hero.jpg' }));
  const alt = html.match(/<img[^>]*alt="([^"]*)"/)[1];
  assert.match(alt, /^Four gold plated cubic zirconia tennis chains/);
  assert.ok(!/silver/i.test(alt), alt);
});

const srcset = (html) => html.match(/srcset="([^"]*)"/)?.[1].split(',').map((s) => s.trim().split(/\s+/)) ?? [];

test('bundled photos offer smaller copies to phones and the full file to sharp screens', async () => {
  const html = await renderFile('snippets/regnum-asset-img.liquid', {
    file: 'a.jpg', width: 1500, height: 1000, sizes: '50vw', class: 'c', alt: 'Say "hi"', loading: 'lazy',
  });
  assert.deepEqual(srcset(html), [
    ['/assets/a_400x.jpg', '400w'],
    ['/assets/a_600x.jpg', '600w'],
    ['/assets/a_800x.jpg', '800w'],
    ['/assets/a_1200x.jpg', '1200w'],
    ['/assets/a.jpg', '1500w'],
  ]);
  for (const s of ['src="/assets/a.jpg"', 'sizes="50vw"', 'class="c"', 'alt="Say &#34;hi&#34;"', 'width="1500"', 'height="1000"', 'loading="lazy"']) {
    assert.ok(html.includes(s), `${s} in ${html}`);
  }
  assert.ok(!html.includes('fetchpriority'));
});

test('every section serves its bundled photo at the size it is shown', async () => {
  const cases = [
    ['sections/regnum-hero.liquid', sec({ fallback_image: 'a.jpg' }), 2000, '100vw'],
    ['sections/regnum-craft.liquid', sec({ fallback_image: 'a.jpg' }), 1350, '(min-width: 750px) 50vw, 100vw'],
    ['sections/regnum-width-tiles.liquid', sec({}, [{ type: 'width', settings: { width_label: '3mm', name: 'Subtle', fallback_image: 'a.jpg' } }]), 800, '(min-width: 990px) 720px, 100vw'],
    [GRID, sec({ image_ratio: 'wide', columns_desktop: '4' }, gridItems()), 900, '(min-width: 990px) 25vw, 50vw'],
  ];
  for (const [file, ctx, full, sizes] of cases) {
    const html = await renderFile(file, ctx);
    assert.deepEqual(srcset(html).at(-1), ['/assets/a.jpg', `${full}w`], file);
    assert.ok(html.includes(`sizes="${sizes}"`), `${file} sizes`);
  }
});

test('hero photo loads first', async () => {
  const html = await renderFile('sections/regnum-hero.liquid', sec({ fallback_image: 'a.jpg' }));
  assert.match(html, /<img[^>]*fetchpriority="high"/);
  assert.ok(!html.includes('loading="lazy"'));
});

test('no broken image when the fallback field is cleared', async () => {
  for (const name of ['regnum-hero', 'regnum-craft', 'regnum-specs']) {
    const html = await renderFile(`sections/${name}.liquid`, sec({ image: null, fallback_image: '', heading: 'H' }));
    assert.ok(!html.includes('<img'), name);
  }
  const tiles = await renderFile(
    'sections/regnum-width-tiles.liquid',
    sec({ heading: 'H' }, [{ type: 'width', settings: { width_label: '7mm', name: 'New', image: null, fallback_image: '' } }]),
  );
  assert.ok(!tiles.includes('regnum-widths__media'), 'no empty image box for a width without an image');
  assert.ok(tiles.includes('7mm'));
});

test('length guide spreads 16" to 24" from the neck base to the upper chest', async () => {
  const html = await renderFile('sections/regnum-length-guide.liquid', sec({ heading: 'H' }, lengthBlocks([16, 24])));
  // Lowest drawn point of "M x ys Q 130 yc x ys" is (ys + yc) / 2.
  const bottom = (n) => {
    const [, ys, yc] = html.match(new RegExp(`data-length="${n}" d="M[\\d.]+ ([\\d.]+) Q130 ([\\d.]+) `)).map(Number);
    return (ys + yc) / 2;
  };
  assert.ok(bottom(16) >= 70, `16" sits at the base of the neck, got ${bottom(16)}`);
  assert.ok(bottom(24) - bottom(16) >= 70, `spread ${bottom(24) - bottom(16)}`);
  assert.ok(bottom(24) <= 160, `24" stays on the upper chest, got ${bottom(24)}`);
});

// ---------- regnum-image-grid ----------
const GRID = 'sections/regnum-image-grid.liquid';
const quoted = (s) => new RegExp(s.replace('"', '(&quot;|&#34;|")'));
const gridItems = () => [
  { type: 'item', settings: { image: null, fallback_image: 'a.jpg', alt: '', title: '3mm · 18"', subtitle: 'Subtle', text: '' } },
  { type: 'item', settings: { image: null, fallback_image: 'b.jpg', alt: 'Custom alt', title: 'Prong-set, never glued', subtitle: '', text: 'Every stone sits in its own metal prongs.' } },
];

test('image grid renders each item with its bundled image, title, subtitle and text', async () => {
  const html = await renderFile(GRID, sec({ heading: 'Every Size, Worn', text: 'Four widths.', columns_desktop: '4', image_ratio: 'wide' }, gridItems()));
  for (const s of ['Every Size, Worn', 'Four widths.', '/assets/a.jpg', '/assets/b.jpg', 'Subtle', 'Prong-set, never glued', 'Every stone sits in its own metal prongs.', 'regnum-grid__list--4', 'regnum-grid--wide', 'color-scheme-2']) {
    assert.ok(html.includes(s), s);
  }
  assert.match(html, quoted('3mm · 18"'));
  assert.match(html, /\/assets\/a\.jpg"[^>]*width="900"[^>]*height="750"/);
});

test('image grid declares each ratio\'s pixel size on bundled images', async () => {
  for (const [ratio, w, h] of [['wide', 900, 750], ['square', 1500, 1500], ['portrait', 1200, 1500]]) {
    const html = await renderFile(GRID, sec({ image_ratio: ratio }, gridItems()));
    assert.match(html, new RegExp(`/assets/a\\.jpg"[^>]*width="${w}"[^>]*height="${h}"`), ratio);
    assert.ok(html.includes(`regnum-grid--${ratio}`), ratio);
  }
});

test('image grid prefers the picked image', async () => {
  const html = await renderFile(GRID, sec({ image_ratio: 'square', columns_desktop: '3' }, [
    { type: 'item', settings: { image: { src: 'https://cdn/p.jpg', alt: 'p', width: 1000, height: 1000 }, fallback_image: 'a.jpg', alt: '', title: 'T' } },
  ]));
  assert.ok(html.includes('https://cdn/p.jpg'));
  assert.ok(!html.includes('/assets/a.jpg'));
  assert.ok(html.includes('regnum-grid__list--3'));
});

test('image grid renders no media box for an item without any image', async () => {
  const html = await renderFile(GRID, sec({ image_ratio: 'portrait' }, [
    { type: 'item', settings: { image: null, fallback_image: '', alt: '', title: 'Only text' } },
  ]));
  assert.ok(!html.includes('regnum-grid__media'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('Only text'));
});

test('image grid alt text: custom alt, else the title, never empty', async () => {
  const html = await renderFile(GRID, sec({ image_ratio: 'portrait', heading: '' }, [
    { type: 'item', settings: { image: null, fallback_image: 'a.jpg', alt: '', title: 'Title A' } },
    { type: 'item', settings: { image: null, fallback_image: 'b.jpg', alt: 'Alt B', title: 'Title B' } },
    { type: 'item', settings: { image: null, fallback_image: 'c.jpg', alt: '', title: '' } },
  ]));
  const alts = [...html.matchAll(/<img[^>]*alt="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(alts.length, 3);
  assert.equal(alts[0], 'Title A');
  assert.equal(alts[1], 'Alt B');
  assert.ok(alts[2].trim().length > 0, 'third alt is not empty');
});

test('image grid link renders only with both label and url', async () => {
  const withLink = await renderFile(GRID, sec({ link_label: 'Read the Size Guide', link_url: '/pages/size-guide' }, gridItems()));
  assert.ok(withLink.includes('href="/pages/size-guide"'));
  assert.ok(withLink.includes('Read the Size Guide'));
  const noUrl = await renderFile(GRID, sec({ link_label: 'Read the Size Guide', link_url: '' }, gridItems()));
  assert.ok(!noUrl.includes('Read the Size Guide'));
  const noLabel = await renderFile(GRID, sec({ link_label: '', link_url: '/pages/size-guide' }, gridItems()));
  assert.ok(!noLabel.includes('/pages/size-guide'));
});

test('image grid schema: three ratios, 3 or 4 columns, one item block', () => {
  const sc = JSON.parse(read(GRID).split('{% schema %}')[1].split('{% endschema %}')[0]);
  const opt = (id) => sc.settings.find((s) => s.id === id).options.map((o) => o.value);
  assert.deepEqual(opt('image_ratio'), ['wide', 'square', 'portrait']);
  assert.deepEqual(opt('columns_desktop'), ['3', '4']);
  assert.deepEqual(sc.blocks.map((b) => b.type), ['item']);
  assert.deepEqual(sc.blocks[0].settings.map((s) => s.id), ['image', 'fallback_image', 'alt', 'title', 'subtitle', 'text']);
});

const picked = (alt) => ({ src: 'https://cdn/p.jpg', alt, width: 1000, height: 1000 });

test('image grid: a picked image never inherits the bundled photo\'s description', async () => {
  const html = await renderFile(GRID, sec({ image_ratio: 'square', heading: 'H' }, [
    { type: 'item', settings: { image: picked('Engraved clasp'), fallback_image: 'a.jpg', alt: 'Bundled photo description', title: 'T1' } },
    { type: 'item', settings: { image: picked(''), fallback_image: 'b.jpg', alt: 'Bundled photo description', title: 'T2' } },
  ]));
  const alts = [...html.matchAll(/<img[^>]*alt="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(alts, ['Engraved clasp', 'T2']);
});

test('image grid sizes match the CSS columns', async () => {
  const item = [{ type: 'item', settings: { image: picked('p'), fallback_image: '', alt: '', title: 'T' } }];
  const three = await renderFile(GRID, sec({ columns_desktop: '3' }, item));
  assert.match(three, /sizes="\(min-width: 750px\) 33vw, 100vw"/);
  const four = await renderFile(GRID, sec({ columns_desktop: '4' }, item));
  assert.match(four, /sizes="\(min-width: 990px\) 25vw, 50vw"/);
});

test('image grid preset shows bundled photos, so a new section is never an empty grid', () => {
  const p = JSON.parse(read(GRID).split('{% schema %}')[1].split('{% endschema %}')[0]).presets[0];
  assert.equal(p.settings?.image_ratio, 'portrait');
  assert.ok(p.blocks.length >= 1);
  for (const b of p.blocks) {
    const f = b.settings?.fallback_image;
    assert.ok(f && existsSync(join(ROOT, 'assets', f)), `preset photo ${f}`);
    assert.ok(b.settings.alt?.trim().length > 10, `preset alt for ${f}`);
  }
});

// ---------- regnum-specs ----------
test('specs render label and value rows and skip incomplete rows', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', sec({ heading: 'The Specs', text: 'Everything in one place.' }, [
    { type: 'row', settings: { label: 'Stones', value: '5A cubic zirconia, prong-set' } },
    { type: 'row', settings: { label: 'Clasp', value: '' } },
    { type: 'row', settings: { label: '', value: 'Orphan value' } },
  ]));
  assert.equal((html.match(/<dt/g) || []).length, 1);
  assert.match(html, /<dt[^>]*>Stones<\/dt>\s*<dd[^>]*>5A cubic zirconia, prong-set<\/dd>/);
  assert.ok(!html.includes('Orphan value'));
  for (const s of ['The Specs', 'Everything in one place.', 'color-scheme-2']) assert.ok(html.includes(s), s);
});

test('specs show the build photo beside the list when one is set', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', sec({ heading: "How it's built", image: null, fallback_image: 'regnum-craft.jpg' }, [{ type: 'row', settings: { label: 'Clasp', value: 'Box clasp' } }]));
  assert.match(html, /class="regnum-specs__layout regnum-specs__layout--media"/);
  assert.match(html, /<div class="regnum-specs__media">\s*<img\s+class="regnum-specs__img"[^>]*src="\/assets\/regnum-craft\.jpg"[^>]*width="1350"[^>]*height="900"[^>]*loading="lazy"/);
  assert.ok(html.includes('sizes="(min-width: 750px) 50vw, 100vw"'));
  assert.ok(html.includes('alt="Close-up of prong-set cubic zirconia stones on a tennis chain"'));
});

test('specs without a photo render no media column', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', sec({ heading: 'H', image: null, fallback_image: '' }, [{ type: 'row', settings: { label: 'Clasp', value: 'Box clasp' } }]));
  assert.ok(!html.includes('regnum-specs__media'));
  assert.ok(!html.includes('regnum-specs__layout--media'));
});

test('a picked build photo of any shape is cropped to 3:2', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', sec({ heading: 'H', image: { src: 'https://cdn/tall.jpg', alt: 'Tall', width: 1000, height: 3000 } }, []));
  const img = html.match(/<img[^>]*>/)[0];
  assert.ok(img.includes('https://cdn/tall.jpg') && img.includes('regnum-specs__img'), img);
  const css = read('assets/regnum.css');
  assert.match(css, /\.regnum-specs__img \{[^}]*aspect-ratio: 3 \/ 2;[^}]*object-fit: cover;/);
});

test('specs render no empty table when no row is complete', async () => {
  const html = await renderFile('sections/regnum-specs.liquid', sec({ heading: 'The Specs' }, [
    { type: 'row', settings: { label: 'Clasp', value: '' } },
  ]));
  assert.ok(!html.includes('regnum-specs__list'));
  assert.ok(html.includes('The Specs'));
});

// ---------- Footer links shown while a footer menu is empty ----------
const FOOTER_LINKS = 'snippets/regnum-footer-links.liquid';
const footerLinks = async (set, ctx = {}) => {
  const html = await renderFile(FOOTER_LINKS, { set, request: { path: '/' }, routes: { all_products_collection_url: '/collections/all', account_url: '/account' }, ...ctx });
  return [...html.matchAll(/<a[^>]*href="([^"]*)"[^>]*>\s*([^<]*?)\s*<\/a>/g)].map((m) => [m[2], m[1]]);
};

test('footer Shop links: only collections and pages that exist', async () => {
  assert.deepEqual(
    await footerLinks('shop', { collections: { 'gold-plated': { url: '/collections/gold-plated' } }, pages: { 'size-guide': { url: '/pages/size-guide' } } }),
    [['All Chains', '/collections/all'], ['Gold Plated', '/collections/gold-plated'], ['Size Guide', '/pages/size-guide']],
  );
});

test('footer Help links: English labels, order tracking only with customer accounts', async () => {
  const pages = { contact: { url: '/pages/contact', title: 'Liên hệ' }, faq: { url: '/pages/faq' }, 'jewelry-care': { url: '/pages/jewelry-care' } };
  assert.deepEqual(await footerLinks('help', { pages, shop: { customer_accounts_enabled: true } }), [
    ['Contact Us', '/pages/contact'], ['Track Your Order', '/account'], ['FAQ', '/pages/faq'], ['Jewelry Care', '/pages/jewelry-care'],
  ]);
  const noAccounts = await footerLinks('help', { pages, shop: { customer_accounts_enabled: false } });
  assert.ok(!noAccounts.some(([label]) => label === 'Track Your Order'));
});

test('footer Legal links: only policies that are filled in', async () => {
  assert.deepEqual(
    await footerLinks('legal', { shop: { privacy_policy: { url: '/policies/privacy-policy' }, refund_policy: { url: '/policies/refund-policy' } } }),
    [['Privacy Policy', '/policies/privacy-policy'], ['Refund Policy', '/policies/refund-policy']],
  );
});

test('footer links never claim bestsellers or new arrivals', () => {
  assert.ok(!/bestseller|best seller|new arrival/i.test(read(FOOTER_LINKS)));
});

test('footer falls back to these links only while the menu has no links', () => {
  const src = read('sections/footer.liquid');
  assert.match(src, /block\.settings\.menu\.links\.size > 0/);
  assert.match(src, /render 'regnum-footer-links', set: block\.settings\.fallback_links, heading: block\.settings\.heading/);
});

test('footer column picks its links from its heading when the setting is missing', async () => {
  const schema = JSON.parse(read('sections/footer.liquid').split('{% schema %}')[1].split('{% endschema %}')[0]);
  const setting = schema.blocks.find((b) => b.type === 'link_list').settings.find((x) => x.id === 'fallback_links');
  assert.equal(setting.default, 'auto');
  const labels = async (set, heading) => (await footerLinks(set, { heading })).map(([l]) => l);
  assert.deepEqual(await labels('auto', 'Shop'), ['All Chains']);
  assert.deepEqual(await labels('auto', '<p> Legal </p>'), []);
  assert.deepEqual(await labels('auto', 'Help'), []);
  assert.ok((await renderFile(FOOTER_LINKS, { set: 'auto', heading: 'Shop', routes: { all_products_collection_url: '/collections/all' } })).includes('All Chains'));
  assert.ok(!(await renderFile(FOOTER_LINKS, { set: 'auto', heading: 'Follow us', routes: { all_products_collection_url: '/collections/all' } })).includes('<ul'));
  assert.ok(!(await renderFile(FOOTER_LINKS, { set: 'none', heading: 'Shop', routes: { all_products_collection_url: '/collections/all' } })).includes('<ul'));
});
