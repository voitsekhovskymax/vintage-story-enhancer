import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickRelease, formatCommands, formatReadable, findPackItem, togglePackItem } from '../shared/modlists.ts';

const L = '1.22.7';
const rows = [
  { version: '3.5.2', modid: 'bp', tags: ['1.23.0-pre.1 - 1.23.0-pre.2'] },
  { version: '3.4.12', modid: 'bp', tags: ['1.22.0 - 1.22.7'] },
  { version: '3.4.0', modid: 'bp', tags: ['1.22.0 - 1.22.4'] },
];

test('pickRelease prefers the newest match, then the newest branch', () => {
  assert.deepEqual(pickRelease(rows, L), { release: rows[1], fit: 'match' });
  assert.deepEqual(pickRelease([rows[0], rows[2]], L), { release: rows[2], fit: 'branch' });
  assert.deepEqual(pickRelease([rows[0]], L), { release: null, fit: 'other' });
  assert.deepEqual(pickRelease([], L), { release: null, fit: null });
});

const list = [
  { name: 'Gondor', url: '/show/mod/38761', release: { version: '0.6.0', modid: 'gond', tags: [] }, fit: 'match' },
  { name: 'Cages', url: '/animalcages', release: { version: '5.0.1', modid: 'animalcages', tags: [] }, fit: 'branch' },
  { name: 'Old', url: '/old', release: null, fit: 'other' },
  { name: 'Empty', url: '/empty', release: null, fit: null },
  { name: 'Broken', url: '/broken', release: null, fit: null, error: true },
];

test('formatCommands lists only resolvable mods', () => {
  assert.equal(formatCommands(list), '/moddb install gond 0.6.0\n/moddb install animalcages 5.0.1');
  assert.equal(formatCommands([]), '');
});

test('formatReadable marks branch, missing and failed mods', () => {
  assert.equal(formatReadable(list, L, 'https://m'), [
    'Gondor — 0.6.0 (for 1.22.7) — https://m/show/mod/38761',
    'Cages — 5.0.1 (for 1.22.x) — https://m/animalcages',
    'Old — no release for 1.22.x — https://m/old',
    'Empty — no release for 1.22.x — https://m/empty',
    'Broken — could not load — https://m/broken',
  ].join('\n'));
});

test('pack items match by url or asset id; toggle adds and removes', () => {
  const a = { url: '/betterruins', name: 'BetterRuins', addedAt: 1 };
  const b = { url: '/show/mod/38761', assetid: '38761', name: 'Gondor', addedAt: 2 };
  let pack = togglePackItem([], a);
  pack = togglePackItem(pack, b);
  assert.equal(pack.length, 2);
  assert.equal(findPackItem(pack, { url: '/gondor-alias', assetid: '38761' }), pack[1]);
  assert.equal(findPackItem(pack, { url: '/betterruins' }), pack[0]);
  assert.equal(findPackItem(pack, { url: '/nope', assetid: null }), undefined);
  pack = togglePackItem(pack, { url: '/x', assetid: '38761', name: 'Gondor', addedAt: 3 });
  assert.deepEqual(pack.map((p) => p.name), ['BetterRuins']);
});
