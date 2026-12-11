import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hiddenReason, isStale, namesMatch, normName, toggleAuthor, toggleMod, AUTHOR_CACHE_MS } from '../shared/hidden.ts';

const none = { mods: [], authors: [] };

test('normName / namesMatch with cut titles', () => {
  assert.equal(normName('  Better Ruins Blueprint recipes patch (discont... '), 'better ruins blueprint recipes patch (discont');
  assert.ok(namesMatch('Better Ruins Blueprint recipes patch (discont...', 'Better Ruins Blueprint recipes patch (discontinued)'));
  assert.ok(namesMatch('Extra Ruins', 'extra  ruins'));
  assert.ok(!namesMatch('Extra', 'Extra Ruins and more')); // short prefixes do not count
  assert.ok(!namesMatch('', 'x'));
});

test('hidden mod matches by url or asset id', () => {
  const hidden = { mods: [{ url: '/betterruins', assetid: '3829', name: 'BetterRuins' }], authors: [] };
  assert.equal(hiddenReason({ url: '/betterruins', name: 'BetterRuins' }, hidden, {}), 'mod');
  assert.equal(hiddenReason({ url: '/show/mod/3829', name: 'BetterRuins' }, hidden, {}), 'mod');
  assert.equal(hiddenReason({ url: '/show/mod/38290', name: 'Other' }, hidden, {}), null);
  // hidden from a /show/mod/<id> card, seen later by id only
  const byId = { mods: [{ url: '/show/mod/12', name: 'X' }], authors: [] };
  assert.equal(hiddenReason({ url: '/show/mod/12', name: 'X' }, byId, {}), 'mod');
});

test('hidden author matches through the cached list (url or name)', () => {
  const hidden = { mods: [], authors: [{ hash: 'ABC', name: 'Someone' }] };
  const cache = { ABC: { mods: [{ url: '/justmoreruins', name: 'Just More Ruins' }], at: 1 } };
  assert.equal(hiddenReason({ url: '/justmoreruins', name: 'Just More Ruins' }, hidden, cache), 'author');
  assert.equal(hiddenReason({ url: '/show/mod/555', name: 'Just More Ruins' }, hidden, cache), 'author');
  assert.equal(hiddenReason({ url: '/show/mod/556', name: 'Ruins' }, hidden, cache), null);
  assert.equal(hiddenReason({ url: '/justmoreruins', name: 'Just More Ruins' }, hidden, {}), null);
  assert.equal(hiddenReason({ url: '/x', name: 'x' }, none, cache), null);
});

test('toggles', () => {
  const m = { url: '/a', assetid: '1', name: 'A' };
  const on = toggleMod(none, m);
  assert.equal(on.mods.length, 1);
  assert.equal(toggleMod(on, { url: '/show/mod/1', assetid: '1', name: 'A' }).mods.length, 0);
  const a = toggleAuthor(none, { hash: 'H', name: 'N' });
  assert.equal(a.authors.length, 1);
  assert.equal(toggleAuthor(a, { hash: 'H', name: 'N' }).authors.length, 0);
});

test('author cache staleness', () => {
  assert.ok(isStale(undefined, 10));
  assert.ok(!isStale(1000, 1000 + AUTHOR_CACHE_MS));
  assert.ok(isStale(1000, 1001 + AUTHOR_CACHE_MS));
});
