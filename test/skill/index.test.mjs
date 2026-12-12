import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const skill = new URL('../../skills/vizfootprint/', import.meta.url);
const read = url => readFileSync(url, 'utf8');

it('keeps every topic and example reachable from one short skill index', () => {
  const pending = ['SKILL.md'];
  const found = new Set();
  while (pending.length) {
    const file = pending.pop();
    if (found.has(file)) continue;
    found.add(file);
    const url = new URL(file, skill);
    const text = read(url);
    if (!file.endsWith('.md')) continue;
    for (const [, to] of text.matchAll(/\]\(([^)]+)\)/g)) {
      const resolved = new URL(to, url);
      expect(resolved.href.startsWith(skill.href)).toBe(true);
      pending.push(resolved.href.slice(skill.href.length));
    }
  }
  for (const dir of ['references', 'examples', 'payloads']) {
    for (const entry of readdirSync(new URL(dir, skill))) expect(found.has(dir + '/' + entry)).toBe(true);
  }
  expect(read(new URL('SKILL.md', skill)).length).toBeLessThan(1500);
});
