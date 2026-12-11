import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOpenSearch, splitLangTitle } from '../shared/quicksearch.ts';

const W = 'https://wiki.vintagestory.at/';
const body = (titles) => JSON.stringify(['ore', titles, titles.map(() => ''), titles.map((t) => W + t.replace(/ /g, '_'))]);

test('splitLangTitle', () => {
  assert.deepEqual(splitLangTitle('Ore/uk'), { base: 'Ore', lang: 'uk' });
  assert.deepEqual(splitLangTitle('Ore/pt-br'), { base: 'Ore', lang: 'pt-br' });
  assert.deepEqual(splitLangTitle('Modding:Item Json Properties'), { base: 'Modding:Item Json Properties', lang: null });
  assert.deepEqual(splitLangTitle('Ore'), { base: 'Ore', lang: null });
});

test('translations replace the English page only in the reader language', () => {
  const hits = parseOpenSearch(body(['Ore', 'Ore/de', 'Ore/uk', 'Ore blasting']), 'uk');
  assert.deepEqual(hits.map((h) => [h.title, h.lang]), [['Ore', 'uk'], ['Ore blasting', null]]);
  assert.equal(hits[0].url, W + 'Ore/uk');
});

test('no reader language: only English pages', () => {
  const hits = parseOpenSearch(body(['Ore', 'Ore/de']), null);
  assert.deepEqual(hits.map((h) => h.title), ['Ore']);
});

test('translation without its English page in the results is kept once', () => {
  const hits = parseOpenSearch(body(['Ore/uk', 'Ore']), 'uk');
  assert.deepEqual(hits.map((h) => [h.title, h.lang]), [['Ore', 'uk']]);
});

test('bad input and foreign urls', () => {
  assert.deepEqual(parseOpenSearch('not json', 'uk'), []);
  assert.deepEqual(parseOpenSearch('{"a":1}', 'uk'), []);
  assert.deepEqual(parseOpenSearch(JSON.stringify(['x', ['X'], [''], ['https://evil.example/X']]), null), []);
});

test('limit', () => {
  const titles = Array.from({ length: 10 }, (_, i) => `Page ${i}`);
  assert.equal(parseOpenSearch(body(titles), null, 6).length, 6);
});
