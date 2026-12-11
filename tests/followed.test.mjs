import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLatestVersion, changelogsToOpen, diffFollowed } from '../shared/followed.ts';

test('parseLatestVersion reads the card line', () => {
  assert.equal(parseLatestVersion('\n\t\tLatest version: 0.6.0 from\n\t\t6 days ago'), '0.6.0');
  assert.equal(parseLatestVersion('Latest version: v1.2.3-rc.1 from Sep 22nd at 9:15 PM'), 'v1.2.3-rc.1');
  assert.equal(parseLatestVersion('by Someone'), null);
});

test('changelogsToOpen opens releases newer than the seen one', () => {
  const v = ['0.6.0', '0.5.2', '0.5.1', '0.5.0'];
  assert.equal(changelogsToOpen(v, '0.5.2'), 1);
  assert.equal(changelogsToOpen(v, '0.5.0'), 3);
  assert.equal(changelogsToOpen(v, '0.6.0'), 1);
  assert.equal(changelogsToOpen(v, 'gone'), 1);
  assert.equal(changelogsToOpen(v, null), 1);
  assert.equal(changelogsToOpen(v, '0.5.0', 2), 2);
  assert.equal(changelogsToOpen([], '0.5.0'), 0);
});

test('diffFollowed separates updated mods from first sightings', () => {
  const { updated, baseline } = diffFollowed({ a: '2.0', b: '1.0', c: '3.0' }, { a: '1.9', b: '1.0' });
  assert.deepEqual(updated, { a: '1.9' });
  assert.deepEqual(baseline, { c: '3.0' });
});
