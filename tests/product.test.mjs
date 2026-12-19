import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFile, read } from './helpers/liquid.mjs';

const v = (price, compare) => ({ price, compare_at_price: compare });

const WIDTHS = ['3mm', '4mm', '5mm', '6mm'];
const LENGTHS = ['16"', '18"', '20"', '22"', '24"'];
const TITLES = WIDTHS.flatMap((w) => LENGTHS.map((l) => `${w} / ${l}`));
const HANDLES = { gold: 'gold-plated-tennis-chain', silver: 'silver-tone-tennis-chain' };
const BASE_ID = { gold: 41000, silver: 42000 };

function makeProduct(finish, selectedTitle) {
  const variants = TITLES.map((title, i) => ({ id: BASE_ID[finish] + i, title }));
  const handle = HANDLES[finish];
  return {
    handle,
    url: `/products/${handle}`,
    variants,
    selected_or_first_available_variant: variants.find((x) => x.title === selectedTitle) || variants[0],
  };
}

const silverId = (title) => BASE_ID.silver + TITLES.indexOf(title);

function ctx({ current, selected, siblings }) {
  const product = makeProduct(current, selected);
  const others = siblings ?? Object.keys(HANDLES).filter((f) => f !== current);
  const all_products = { [product.handle]: product };
  for (const f of others) all_products[HANDLES[f]] = makeProduct(f, selected);
  return { product, all_products, section: { id: 'main' } };
}

test('savings shows amount and floored percent', async () => {
  assert.match(await renderFile('snippets/regnum-savings.liquid', { variant: v(5793, 7793) }), /You save \$20\.00 \(25%\)/);
  assert.match(await renderFile('snippets/regnum-savings.liquid', { variant: v(8007, 10007) }), /\(19%\)/);
});

test('savings hidden without a real discount', async () => {
  for (const c of [null, 5793, 5000]) {
    assert.equal((await renderFile('snippets/regnum-savings.liquid', { variant: v(5793, c) })).trim(), '', String(c));
  }
});

test('width names', async () => {
  const n = async (w) => (await renderFile('snippets/regnum-width-name.liquid', { value: w })).trim();
  assert.deepEqual(
    [await n('3mm'), await n('4mm'), await n('5mm'), await n('6mm'), await n('7mm')],
    ['Subtle', 'Classic', 'Signature', 'Statement', ''],
  );
});

test('swatch link follows the selected variant', async () => {
  const html = await renderFile('snippets/regnum-finish-swatches.liquid', ctx({ current: 'gold', selected: '4mm / 20"' }));
  assert.match(html, /regnum-swatch--gold[^>]*is-current[^>]*aria-current="true"|aria-current="true"[^>]*regnum-swatch--gold/);
  assert.ok(html.includes(`/products/silver-tone-tennis-chain?variant=${silverId('4mm / 20"')}`));
  assert.ok(html.includes('Finish: Gold Plated'));
  assert.ok(html.includes('id="Regnum-Swatches-main"'));
});

test('silver page links back to gold and labels Silver Tone', async () => {
  const html = await renderFile('snippets/regnum-finish-swatches.liquid', ctx({ current: 'silver', selected: '6mm / 24"' }));
  assert.ok(html.includes('Finish: Silver Tone'));
  assert.ok(html.includes(`/products/gold-plated-tennis-chain?variant=${BASE_ID.gold + TITLES.indexOf('6mm / 24"')}`));
  assert.ok(html.indexOf('regnum-swatch--gold') < html.indexOf('regnum-swatch--silver'), 'gold first');
});

test('missing sibling renders only the current finish', async () => {
  const html = await renderFile('snippets/regnum-finish-swatches.liquid', ctx({ current: 'gold', selected: '3mm / 16"', siblings: [] }));
  assert.ok(!html.includes('<a '));
  assert.ok(html.includes('regnum-swatch--gold'));
});

test('sibling without a matching variant links to the product only', async () => {
  const c = ctx({ current: 'gold', selected: '4mm / 20"' });
  c.all_products[HANDLES.silver].variants = c.all_products[HANDLES.silver].variants.filter((x) => x.title !== '4mm / 20"');
  const html = await renderFile('snippets/regnum-finish-swatches.liquid', c);
  assert.ok(html.includes('href="/products/silver-tone-tennis-chain"'));
});

test('product outside the two finishes renders nothing', async () => {
  const c = ctx({ current: 'gold', selected: '3mm / 16"' });
  c.product = { ...c.product, handle: 'gift-card', url: '/products/gift-card' };
  assert.equal((await renderFile('snippets/regnum-finish-swatches.liquid', c)).trim(), '');
});

test('variant change re-renders the swatches', () => {
  assert.ok(read('assets/product-info.js').includes("updateSourceFromDestination('Regnum-Swatches')"));
});

test('width name is wired into the button label', () => {
  assert.ok(read('snippets/product-variant-options.liquid').includes("render 'regnum-width-name', value: value.name"));
});

test('price block can show savings and finish_swatches block exists', () => {
  const s = read('sections/main-product.liquid');
  assert.ok(s.includes("render 'regnum-savings', variant: product.selected_or_first_available_variant"));
  assert.ok(s.includes("when 'finish_swatches'"));
  const schema = JSON.parse(s.split('{% schema %}')[1].split('{% endschema %}')[0]);
  const price = schema.blocks.find((b) => b.type === 'price');
  assert.ok(price.settings.some((x) => x.id === 'show_savings' && x.type === 'checkbox' && x.default === false));
  const sw = schema.blocks.find((b) => b.type === 'finish_swatches');
  assert.equal(sw.limit, 1);
});
