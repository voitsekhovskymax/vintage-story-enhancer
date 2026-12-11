import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compareVersions,
  parseTag,
  releaseFit,
  pickLatestStable,
  isFresh,
  toggleUrl,
  branchOf,
  CACHE_TTL_MS,
} from '../shared/gameversion.ts';

test('compareVersions orders dev < pre < rc < stable', () => {
  assert.ok(compareVersions('1.22.0-dev.1', '1.22.0-pre.1') < 0);
  assert.ok(compareVersions('1.22.0-pre.5', '1.22.0-rc.1') < 0);
  assert.ok(compareVersions('1.22.0-rc.3', '1.22.0') < 0);
  assert.ok(compareVersions('1.22.7', '1.22.10') < 0);
  assert.ok(compareVersions('1.23.0-pre.1', '1.22.7') > 0);
  assert.equal(compareVersions('1.22.7', '1.22.7'), 0);
  assert.equal(compareVersions('x', '1.0.0'), 0);
});

test('parseTag handles single versions and ranges', () => {
  assert.deepEqual(parseTag('1.22.0-pre.1 - 1.22.7'), ['1.22.0-pre.1', '1.22.7']);
  assert.deepEqual(parseTag('1.22.0-pre.1 – 1.22.7'), ['1.22.0-pre.1', '1.22.7']);
  assert.deepEqual(parseTag('1.22.0-pre.1 - 1.22.7'), ['1.22.0-pre.1', '1.22.7']);
  assert.deepEqual(parseTag(' 1.21.5 '), ['1.21.5', '1.21.5']);
  assert.deepEqual(parseTag('v1.21.5'), ['1.21.5', '1.21.5']);
  assert.equal(parseTag('banana'), null);
  assert.equal(parseTag('1.21 - 1.22.0'), null);
});

test('releaseFit gives match / branch / other', () => {
  assert.equal(releaseFit(['1.22.0-pre.1 - 1.22.7'], '1.22.7'), 'match');
  assert.equal(releaseFit(['1.22.7'], '1.22.7'), 'match');
  assert.equal(releaseFit(['1.22.0 - 1.22.5'], '1.22.7'), 'branch');
  assert.equal(releaseFit(['1.22.8'], '1.22.7'), 'branch');
  assert.equal(releaseFit(['1.21.0 - 1.22.2'], '1.22.7'), 'branch');
  assert.equal(releaseFit(['1.21.0 - 1.21.6'], '1.22.7'), 'other');
  assert.equal(releaseFit(['1.23.0-pre.1'], '1.22.7'), 'other');
  assert.equal(releaseFit([], '1.22.7'), 'other');
  assert.equal(releaseFit(['junk', '1.22.7'], '1.22.7'), 'match');
  assert.equal(releaseFit(['1.20.0', '1.22.3'], '1.22.7'), 'branch');
});

test('pickLatestStable ignores pre-releases', () => {
  assert.equal(pickLatestStable(['1.22.6', '1.23.0-pre.2', '1.22.7', '1.4.8']), '1.22.7');
  assert.equal(pickLatestStable(['1.9.0', '1.10.0']), '1.10.0');
  assert.equal(pickLatestStable([]), null);
  assert.equal(pickLatestStable(['1.23.0-rc.1']), null);
});

test('branchOf', () => {
  assert.equal(branchOf('1.22.7'), '1.22');
  assert.equal(branchOf('1.23.0-pre.2'), '1.23');
});

test('isFresh uses a 24h TTL', () => {
  assert.equal(CACHE_TTL_MS, 86_400_000);
  assert.equal(isFresh(0, CACHE_TTL_MS - 1), true);
  assert.equal(isFresh(0, CACHE_TTL_MS + 1), false);
  assert.equal(isFresh(1000, 0), false);
});

test('toggleUrl adds, removes and replaces mv', () => {
  assert.equal(toggleUrl('https://m/list/mod?sortby=x', '1.22'), 'https://m/list/mod?sortby=x&mv=1.22');
  assert.equal(toggleUrl('https://m/list/mod?mv=1.22&sortby=x', '1.22'), 'https://m/list/mod?sortby=x');
  assert.equal(toggleUrl('https://m/list/mod?mv=1.21', '1.22'), 'https://m/list/mod?mv=1.22');
  assert.equal(toggleUrl('https://m/list/mod?mv=1.22', '1.22'), 'https://m/list/mod');
  assert.equal(toggleUrl('https://m/list/mod?gv%5B%5D=1&text=a+b', '1.22'), 'https://m/list/mod?gv%5B%5D=1&text=a+b&mv=1.22');
});
