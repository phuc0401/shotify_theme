import { createHash } from 'node:crypto';

// Words that must never appear in storefront copy (spec §2 anti-goals).
export const FORBIDDEN = [
  ['diamond', /\bdiamond/i],
  ['moissanite', /\bmoissanite/i],
  ['vvs', /\bvvs\b/i],
  ['solid gold', /\bsolid gold\b/i],
  ['sterling', /\bsterling\b/i],
  ['925', /\b925\b/],
  ['waterproof', /\bwaterproof/i],
  ['tarnish-free', /\btarnish[- ]free/i],
  ['hypoallergenic', /\bhypoallergenic/i],
  ['nickel-free', /\bnickel[- ]free/i],
  ['handmade', /\bhand ?made/i],
  ['hand-set', /\bhand[- ]set/i],
  ['adjustable', /\badjustable/i],
];

// Blocked terms, as sha-256 of the lowercase term with spaces removed. A word,
// or two adjacent words joined, is checked against the list.
export const BLOCKED_HASHES = [
  'a9aa319f40ddff4ac76b45ddaf23cdba3b89d073829d3cfb308dd38cb2aa4b8a',
  'aa9633d636b5153c12cb161bfe780657f576ac94e860f285f1bec1eb94026b36',
  '84971c6edf78c757c1fa6308fb1d5d2180987e5580f4719721031cac56ecedff',
  'cbc62794911ff31b2864ecd3dbbbee7ebcb7ea41c5a42e2cba377f3cfdb42811',
  'df6e7838607d27ed2ddf4b71763b94b692f6d5acee8c03a7d2d83c30e1b00902',
];

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

function hasBlockedTerm(text, hashes) {
  const wanted = new Set(hashes);
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const seen = new Set();
  for (let i = 0; i < words.length; i++) {
    for (const candidate of [words[i], words[i] + (words[i + 1] ?? '')]) {
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      if (wanted.has(sha256(candidate))) return true;
    }
  }
  return false;
}

export function findForbidden(text, blockedHashes = BLOCKED_HASHES) {
  const found = FORBIDDEN.filter(([, re]) => re.test(text)).map(([label]) => label);
  if (hasBlockedTerm(text, blockedHashes)) found.push('blocked term');
  return found;
}
