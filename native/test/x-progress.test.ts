import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allRead, hasUnreadAddition, setRead } from '../../src/js/x-progress.mjs';

test('a pending follow-up is separate from the day and requires a read root', () => {
  const read = new Set<string>();
  const thread = ['2130765953248219347', '2130921535150195097'];
  assert.equal(hasUnreadAddition(read, thread), false);
  setRead(read, thread.slice(0, 1), true);
  assert.equal(allRead(read, thread.slice(0, 1)), true);
  assert.equal(hasUnreadAddition(read, thread), true);
  setRead(read, thread.slice(1), true);
  assert.equal(hasUnreadAddition(read, thread), false);
  setRead(read, thread.slice(0, 1), false);
  assert.equal(hasUnreadAddition(read, thread), false);
  assert.equal(allRead(read, thread.slice(1)), true);
});

test('new replies and backfilled parents reopen a read thread without clearing earlier progress', () => {
  const read = new Set(['124']);
  assert.equal(allRead(read, ['124']), true);
  assert.equal(allRead(read, ['123', '124']), false);
  setRead(read, ['123', '124'], true);
  assert.equal(allRead(read, ['124', '123']), true);
  assert.equal(allRead(read, ['123', '124', '125']), false);
  assert.deepEqual([...read].sort(), ['123', '124']);
});

test('bulk read and unread affect only the selected day and visible groups', () => {
  const read = new Set(['earlier']);
  for (const ids of [['123', '124'], ['125']]) setRead(read, ids, true);
  assert.deepEqual([...read], ['earlier', '123', '124', '125']);
  setRead(read, ['123', '124'], false);
  assert.deepEqual([...read], ['earlier', '125']);
});
