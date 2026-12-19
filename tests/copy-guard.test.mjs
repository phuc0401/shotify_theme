import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { findForbidden, BLOCKED_HASHES } from './helpers/copy-guard.mjs';
import { renderString, read, ROOT } from './helpers/liquid.mjs';

const list = (dir, re) => readdirSync(join(ROOT, dir)).filter((f) => re.test(f)).map((f) => `${dir}/${f}`);

export function storefrontFiles() {
  return [
    ...list('templates', /\.json$/),
    ...list('sections', /-group\.json$/),
    ...list('sections', /^regnum-.*\.liquid$/),
    ...list('snippets', /^regnum-.*\.liquid$/),
    'config/settings_data.json',
  ];
}

test('findForbidden flags claim words', () => {
  assert.deepEqual(findForbidden('Waterproof diamond chain, 925 silver').sort(), ['925', 'diamond', 'waterproof']);
  assert.deepEqual(findForbidden('5A cubic zirconia, gold plated'), []);
});

test('findForbidden does not flag 925 inside longer numbers', () => {
  assert.deepEqual(findForbidden('Order #19250 shipped'), []);
});

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

test('blocked terms are matched by hash, as one word or two', () => {
  const hashes = [sha256('acmecorp')];
  assert.deepEqual(findForbidden('Fulfilled by AcmeCorp.', hashes), ['blocked term']);
  assert.deepEqual(findForbidden('Fulfilled by Acme Corp', hashes), ['blocked term']);
  assert.deepEqual(findForbidden('Fulfilled by Acme', hashes), []);
});

test('blocked-term list is five sha-256 hashes', () => {
  assert.equal(BLOCKED_HASHES.length, 5);
  for (const h of BLOCKED_HASHES) assert.match(h, /^[0-9a-f]{64}$/);
});

const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?)$/i;

test('no tracked file contains a blocked term', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !BINARY.test(f));
  assert.ok(files.length > 300, 'git ls-files listed the repo');
  for (const f of files) assert.ok(!findForbidden(read(f)).includes('blocked term'), f);
});

test('storefront files contain no forbidden words', () => {
  for (const f of storefrontFiles()) assert.deepEqual(findForbidden(read(f)), [], f);
});

test('renderString applies stub filters', async () => {
  assert.equal(await renderString('{{ 5793 | money }}', {}), '$57.93');
  assert.equal(await renderString("{{ 'a.css' | asset_url }}", {}), '/assets/a.css');
});
