import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cameFromTranslation, canAutoOpen, dismiss, normLang, parsePercent, pickOffer, preferredLang, DISMISSED_MAX,
} from '../shared/wikilang.ts';

const links = [
  { lang: 'de', href: '/Ore/de', name: 'Deutsch', percent: 6 },
  { lang: 'pt-BR', href: '/Ore/pt-br', name: 'português do Brasil', percent: 70 },
  { lang: 'ru', href: '/Ore/ru', name: 'русский', percent: 100 },
  { lang: 'uk', href: '/Ore/uk', name: 'українська', percent: null },
];
const prefs = { lang: null, auto: false, dismissed: [] };

test('parsePercent', () => {
  assert.equal(parsePercent('Руда (100% перекладено)'), 100);
  assert.equal(parsePercent('Erz (6% translated)'), 6);
  assert.equal(parsePercent('Ore'), null);
  assert.equal(parsePercent(null), null);
});

test('normLang', () => {
  assert.equal(normLang('uk-UA'), 'uk');
  assert.equal(normLang('pt-BR'), 'pt-br');
  assert.equal(normLang('pt_BR'), 'pt-br');
  assert.equal(normLang('zh-Hans'), 'zh');
  assert.equal(normLang('en-GB'), null);
  assert.equal(normLang(''), null);
});

test('preferredLang: choice, then wiki UI, then browser', () => {
  assert.equal(preferredLang({ ...prefs, lang: 'ru' }, 'uk', 'de-DE'), 'ru');
  assert.equal(preferredLang(prefs, 'uk', 'de-DE'), 'uk');
  assert.equal(preferredLang(prefs, 'en', 'de-DE'), 'de');
  assert.equal(preferredLang(prefs, 'en', 'en-US'), null);
});

test('pickOffer skips missing and barely translated pages', () => {
  assert.equal(pickOffer(links, 'ru')?.href, '/Ore/ru');
  assert.equal(pickOffer(links, 'pt-br')?.href, '/Ore/pt-br');
  assert.equal(pickOffer(links, 'uk')?.href, '/Ore/uk'); // unknown progress: offer
  assert.equal(pickOffer(links, 'de'), null); // 6%
  assert.equal(pickOffer(links, 'fr'), null);
  assert.equal(pickOffer(links, null), null);
});

test('auto open only when chosen and near complete', () => {
  assert.ok(canAutoOpen(links[2], { ...prefs, auto: true }));
  assert.ok(!canAutoOpen(links[2], prefs));
  assert.ok(!canAutoOpen(links[1], { ...prefs, auto: true })); // 70%
  assert.ok(!canAutoOpen(links[3], { ...prefs, auto: true })); // unknown
});

test('cameFromTranslation', () => {
  assert.ok(cameFromTranslation('https://wiki.vintagestory.at/Ore/uk', '/Ore'));
  assert.ok(cameFromTranslation('https://wiki.vintagestory.at/Ore/pt-br#x', '/Ore'));
  assert.ok(!cameFromTranslation('https://wiki.vintagestory.at/Ore_blasting', '/Ore'));
  assert.ok(!cameFromTranslation('https://wiki.vintagestory.at/Iron/uk', '/Ore'));
  assert.ok(!cameFromTranslation('https://example.com/Ore/uk', '/Ore'));
  assert.ok(!cameFromTranslation('', '/Ore'));
});

test('dismiss keeps a bounded, unique list', () => {
  let p = prefs;
  for (let i = 0; i < DISMISSED_MAX + 5; i++) p = dismiss(p, `/P${i}`);
  assert.equal(p.dismissed.length, DISMISSED_MAX);
  p = dismiss(p, '/P10');
  assert.equal(p.dismissed[0], '/P10');
  assert.equal(p.dismissed.filter((x) => x === '/P10').length, 1);
});
