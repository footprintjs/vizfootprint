// Who may write to npm, and after what. Read from the workflow itself.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync(new URL('../../../.github/workflows/npm-release.yml', import.meta.url), 'utf8');
const [head, body] = workflow.split('\njobs:\n');
const jobs = Object.fromEntries(body.split(/^ {2}(?=\w+:$)/m).filter(Boolean).map(job => [job.match(/^\w+/)[0], job]));
const jobsWith = text => Object.keys(jobs).filter(name => jobs[name].includes(text));

test('a version is published, tried, and only then the default one', () => {
  assert.deepEqual(Object.keys(jobs), ['preview', 'publish', 'install', 'latest']);
  assert.match(jobs.publish, /^ {4}needs: preview\n {4}if: inputs\.mode == 'publish'$/m);
  assert.match(jobs.install, /^ {4}needs: publish$/m);
  assert.match(jobs.latest, /^ {4}needs: install$/m);
  // A condition such as always() would let the label move after a failed install.
  assert.deepEqual(Object.keys(jobs).filter(name => /^ {4}if:/m.test(jobs[name])), ['preview', 'publish']);
  assert.doesNotMatch(workflow, /continue-on-error/);
});

test('only the two jobs that write to npm have an identity, both in the npm environment', () => {
  assert.doesNotMatch(head, /id-token/);
  assert.deepEqual(jobsWith('id-token: write'), ['publish', 'latest']);
  assert.deepEqual(jobsWith('environment: npm'), ['publish', 'latest']);
  assert.doesNotMatch(workflow, /secrets\.|NODE_AUTH_TOKEN/);
});
