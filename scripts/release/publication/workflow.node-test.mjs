// Who may write to npm, and after what. Read from the workflow itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync(new URL('../../../.github/workflows/npm-release.yml', import.meta.url), 'utf8');
const [head, body] = workflow.split('\njobs:\n');
const jobs = Object.fromEntries(body.split(/^ {2}(?=[^\s#][^\n]*$)/m).filter(Boolean).map(job => [job.match(/^[^\s:]+/)[0], job]));
const jobsWith = text => Object.keys(jobs).filter(name => jobs[name].includes(text));

test('a version is published, tried, and only then the default one', () => {
  assert.deepEqual(Object.keys(jobs), ['preview', 'publish', 'install', 'latest']);
  assert.match(jobs.publish, /^ {4}needs: preview\n {4}if: inputs\.mode == 'publish'$/m);
  assert.match(jobs.install, /^ {4}needs: publish$/m);
  assert.match(jobs.latest, /^ {4}needs: install$/m);
  // A condition such as always() would let the label move after a failed install.
  assert.deepEqual(Object.keys(jobs).filter(name => /^ {4}if:/m.test(jobs[name])), ['preview', 'publish']);
});

test('each line is one plain word with its value, so the tests below read what GitHub reads', () => {
  // YAML can also go on in the next line, put a step in braces, quote a word, or have a tab. None of that is needed here.
  const plain = /^(?: {2})*(?:- )?[A-Za-z_][\w-]*:(?: \S.*)?$/;
  assert.deepEqual(workflow.split('\n').filter(line => !/^\s*(#.*)?$/.test(line) && !plain.test(line)), []);
  assert.doesNotMatch(workflow, /\t|: [|>][-+\d]*$/m);
});

test('a job and a step hold what is named here and nothing else, so none is skipped or fails unseen', () => {
  // `if`, `shell`, `continue-on-error` and a step's own time are not among them. One that needs such a word argues for it here first.
  const keysAt = (text, start) => [...new Set([...text.matchAll(start)].map(([, key]) => key))].sort();
  assert.deepEqual(keysAt(head, /^([^\s#].*?):(?: |$)/gm), ['concurrency', 'env', 'name', 'on', 'permissions']);
  for (const [name, job] of Object.entries(jobs)) {
    const [about, steps] = job.split('\n    steps:\n');
    const known = ['environment', 'if', 'needs', 'permissions', 'runs-on', 'strategy', 'timeout-minutes'];
    assert.deepEqual(keysAt(about, /^ {4}([^\s#].*?):(?: |$)/gm).filter(key => !known.includes(key)), [], name);
    assert.deepEqual(keysAt(steps, /^ {6}(?:- | {2})([^\s#].*?):(?: |$)/gm), ['env', 'name', 'run', 'uses', 'with'], name);
  }
});

test('each job runs one program of this folder, after npm itself, and nothing hides how it ends', () => {
  const all = (job, key) => [...job.matchAll(new RegExp(`^ {6}(?:- | {2})${key}: (.*)$`, 'gm'))].map(([, value]) => value);
  const program = { preview: 'release.mjs preview', publish: 'release.mjs publish', install: 'installed.mjs', latest: 'promote.mjs' };
  for (const [name, job] of Object.entries(jobs)) {
    // Code of others: these three actions, each at one commit.
    assert.deepEqual(all(job, 'uses').map(action => action.replace(/@[0-9a-f]{40}$/, '')),
      ['actions/checkout', 'actions/setup-node', 'actions/download-artifact'], name);
    const [npm, own, ...more] = all(job, 'run');
    assert.match(npm, /^npm install --global npm@11\.\d+\.\d+ --ignore-scripts --no-audit --no-fund$/, name);
    assert.deepEqual([own, more], ['node scripts/release/publication/' + program[name], []], name);
  }
});

test('both supported versions of Node install it from npm', () => {
  assert.match(jobs.install, /^ {4}strategy:\n {6}fail-fast: false\n {6}matrix:\n {8}node: \[22, 24\]\n {4}steps:$/m);
  assert.match(jobs.install, /^ {10}node-version: \$\{\{ matrix\.node \}\}$/m);
});

test('the job that moves the label outlives every look of it', () => {
  const minutes = Number(jobs.latest.match(/^ {4}timeout-minutes: (\d+)$/m)[1]);
  // One look before the move and 25 after it, of 20 seconds each, with 24 pauses of 5 seconds between them, and room for the steps before.
  assert(minutes * 60 > 26 * 20 + 24 * 5 + 180, `${minutes} minutes are too few`);
});

test('only the two jobs that write to npm have an identity, both in the npm environment', () => {
  assert.match(head, /^permissions:\n {2}contents: read\n {2}actions: read\n$/m);
  assert.deepEqual(workflow.match(/\S+ write\b|write-all/g), ['id-token: write', 'id-token: write']);
  assert.deepEqual(jobsWith('id-token: write'), ['publish', 'latest']);
  assert.deepEqual(jobsWith('environment: npm'), ['publish', 'latest']);
  assert.doesNotMatch(workflow, /secrets\.|NODE_AUTH_TOKEN/);
});

test('the job that moves the label has an npm that can do it', () => {
  const [major, minor] = jobs.latest.match(/npm@(\d+)\.(\d+)\.\d+ /).slice(1).map(Number);
  assert(major === 11 && minor >= 21, 'npm 11.21.0 is the first one of its line');
});
