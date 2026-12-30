import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labels, moveLatest, mustMove } from './latest.mjs';

const pack = { name: 'vizfootprint', version: '12.1.1' };

test('the label moves forward only', () => {
  for (const latest of ['12.1.0', '12.0.9', '11.10.0', '9.99.99', '12.1.1-beta.0', '0.0.0-stage']) {
    assert.equal(mustMove(latest, '12.1.1'), true, latest);
  }
  assert.equal(mustMove('12.1.1', '12.1.1'), false);
  for (const latest of ['12.1.2', '12.2.0', '12.10.0', '13.0.0', '13.0.0-beta.0']) {
    assert.throws(() => mustMove(latest, '12.1.1'), /does not go back/, latest);
  }
  for (const version of ['12.1.1-beta.0', '12.1', 'next', undefined]) assert.throws(() => mustMove('12.1.0', version));
  for (const latest of [undefined, null, '', 'latest', '12.1']) assert.throws(() => mustMove(latest, '12.1.1'), /did not say/);
});

/** A registry that shows a moved label after some looks. `answers`: the error that npm gives to the move. */
function registry(latest, { after = 0, answers, moves = true, lost = () => false } = {}) {
  let left, asked, looks = 0;
  const calls = [];
  return {
    calls,
    read: async name => {
      calls.push('read ' + name);
      if (lost(looks++)) throw new Error('HTTP 503');
      return { next: '12.1.1', latest: asked && left-- <= 0 ? asked : latest };
    },
    move: spec => {
      calls.push('move ' + spec);
      if (moves) [asked, left] = [spec.split('@')[1], after];
      if (answers) throw answers;
    },
    pause: async () => { calls.push('pause'); },
  };
}

test('it moves once, and waits until npm shows it', async () => {
  const npm = registry('12.1.0', { after: 2 });
  assert.equal(await moveLatest(pack, npm), true);
  assert.deepEqual(npm.calls, ['read vizfootprint', 'move vizfootprint@12.1.1',
    'read vizfootprint', 'pause', 'read vizfootprint', 'pause', 'read vizfootprint']);
});

test('a look that fails after the move is no answer', async () => {
  assert.equal(await moveLatest(pack, registry('12.1.0', { lost: look => look === 1 || look === 2 })), true);
  await assert.rejects(moveLatest(pack, registry('12.1.0', { lost: look => look > 0 })), /does not show it yet/);
  const npm = registry('12.1.0', { after: Infinity });
  await assert.rejects(moveLatest(pack, npm), /does not show it yet/);
  assert.equal(npm.calls.filter(call => call === 'pause').length, 24);
});

test('without a first look nothing moves', async () => {
  const npm = registry('12.1.0', { lost: () => true });
  await assert.rejects(moveLatest(pack, npm), /503/);
  assert.deepEqual(npm.calls, ['read vizfootprint']);
});

test('a second run finds it there, and a newer one stays', async () => {
  for (const [latest, answer] of [['12.1.1', false], ['12.2.0', /does not go back/]]) {
    const npm = registry(latest);
    if (answer === false) assert.equal(await moveLatest(pack, npm), false);
    else await assert.rejects(moveLatest(pack, npm), answer);
    assert.deepEqual(npm.calls, ['read vizfootprint']);
  }
});

test('an error of npm says what to do, unless the label has moved all the same', async () => {
  const answers = new Error('E403');
  await assert.rejects(moveLatest(pack, registry('12.1.0', { answers, moves: false })), error => {
    assert.match(error.message, /Allow npm dist-tag/);
    assert.match(error.message, /npm dist-tag add vizfootprint@12\.1\.1 latest$/);
    return error.cause === answers;
  });
  assert.equal(await moveLatest(pack, registry('12.1.0', { answers })), true);
});

test('the labels come from the public registry', async () => {
  const ask = status => async url => {
    assert.equal(url, 'https://registry.npmjs.org/-/package/vizfootprint/dist-tags');
    return Response.json({ latest: '12.1.0' }, { status });
  };
  assert.deepEqual(await labels('vizfootprint', ask(200)), { latest: '12.1.0' });
  await assert.rejects(labels('vizfootprint', ask(503)), /HTTP 503/);
});

test('an answer without labels is no answer', async () => {
  const empty = async () => Response.json(null);
  const page = async () => new Response('<html></html>');
  for (const answer of [empty, page]) await assert.rejects(labels('vizfootprint', answer), /npm answered with no labels of vizfootprint/);
  assert.throws(() => mustMove(['12.1.1'], '12.1.2'), /npm did not say which version latest names/);
  let looks = 0;
  const read = name => (looks++ === 1 ? labels(name, empty) : Promise.resolve({ latest: looks === 1 ? '12.1.0' : '12.1.1' }));
  assert.equal(await moveLatest(pack, { read, move: () => {}, pause: async () => {} }), true);
  assert.equal(looks, 3);
});
