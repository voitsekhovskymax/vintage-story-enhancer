import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewTitle, clipText } from '../shared/wikipreview.ts';

const O = 'https://wiki.vintagestory.at';

test('previewTitle maps article links to titles', () => {
  assert.equal(previewTitle('/Iron', O), 'Iron');
  assert.equal(previewTitle('/Special:MyLanguage/Iron_bloom', O), 'Iron_bloom');
  assert.equal(previewTitle('/Iron/uk', O), 'Iron/uk');
  assert.equal(previewTitle('/Iron#Smithing', O), 'Iron');
  assert.equal(previewTitle('/index.php?title=Copper', O), 'Copper');
  assert.equal(previewTitle(`${O}/Modding:Getting_Started`, O), 'Modding:Getting_Started');
  assert.equal(previewTitle('/Caf%C3%A9', O), 'Café');
});

test('previewTitle skips non-articles', () => {
  assert.equal(previewTitle('/File:Ingot-iron.png', O), null);
  assert.equal(previewTitle('/Category:Metals', O), null);
  assert.equal(previewTitle('/Special:RecentChanges', O), null);
  assert.equal(previewTitle('/Template:Infobox', O), null);
  assert.equal(previewTitle('/User:Someone', O), null);
  assert.equal(previewTitle('/Talk:Iron', O), null);
  assert.equal(previewTitle('/User_talk:Someone', O), null);
  assert.equal(previewTitle('/index.php?title=Iron&action=edit', O), null);
  assert.equal(previewTitle('/Iron?oldid=5', O), null);
  assert.equal(previewTitle('https://www.vintagestory.at/', O), null);
  assert.equal(previewTitle('#Smithing', `${O}/Iron`), 'Iron');
  assert.equal(previewTitle('/', O), null);
});

test('clipText tidies and shortens', () => {
  assert.equal(clipText('  Iron is a  tier 4 metal .\n'), 'Iron is a tier 4 metal.');
  const long = 'word '.repeat(100);
  const out = clipText(long, 50);
  assert.ok(out.length <= 51 && out.endsWith('…'), out);
  assert.equal(clipText('short', 50), 'short');
  assert.equal(clipText('<translate> An iron bloom is <!--T:4--> porous. </translate>'), 'An iron bloom is porous.');
});
