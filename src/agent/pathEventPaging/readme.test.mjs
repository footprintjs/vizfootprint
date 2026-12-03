/**
 * The `js` blocks of `./README.md` and of `../overviewBudget/README.md`, run
 * as they are written there, against a real port. A block's `// →` comment is
 * read as the value the block returns.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { fixture, pathsOnly } from './public.coverage.helpers.mjs';

const AsyncFunction = (async () => {}).constructor;

function jsBlocks(readme) {
  const text = readFileSync(new URL(readme, import.meta.url), 'utf8');
  return [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(match => match[1]);
}

const run = (block, port) => new AsyncFunction('port', block)(port);

/** The value written after `// →`, its comment lines joined by one space. */
function shown(block) {
  const lines = block.slice(block.indexOf('// →') + '// →'.length).split('\n').map(line => line.replace(/^\/\/\s*/, '').trim());
  return new Function(`return (${lines.join(' ')});`)();
}

async function sessionWith(events) {
  const f = await fixture(1);
  let name = 'main';
  for (let i = 1; i < events; i++) {
    const next = name === 'main' ? 'm2' : 'main';
    expect((await f.port.call('viz.paths', { action: 'rename', name, newName: next })).ok).toBe(true);
    name = next;
  }
  return f;
}

/** The port the README opens: a budget, paging, and the host's grant. */
const readmePort = f => vizAsTools(f.session, { overviewMaxBytes: 16000, pathEventPaging: true, readPosition: f.current });

describe('`./README.md`', () => {
  const blocks = jsBlocks('./README.md');

  it('has the two blocks this file runs', () => expect(blocks).toHaveLength(2));

  it('the reading loop: 5,000 events, 249 page calls, and the events an ordinary port serves', async () => {
    const f = await sessionWith(5000);
    const port = readmePort(f);
    let pageCalls = 0;
    const counted = { call: (name, args) => { if (name === 'viz.paths') pageCalls++; return port.call(name, args); } };
    const read = await run(blocks[0], counted);
    expect(read.total).toBe(5000);
    expect(pageCalls).toBe(249);
    expect(read.events).toStrictEqual((await vizAsTools(f.session).call('viz.whats_here', pathsOnly)).paths.events);
  });

  it('a continuation the port does not hold: the reply is the one the comment shows', async () => {
    const port = readmePort(await sessionWith(30));
    expect(await run(blocks[1], port)).toStrictEqual(shown(blocks[1]));
  });
});

describe('`../overviewBudget/README.md`', () => {
  const blocks = jsBlocks('../overviewBudget/README.md');

  it('has the two blocks this file runs', () => expect(blocks).toHaveLength(2));

  it.each([[0, 'a misspelt part'], [1, 'a `since` longer than a position']])(
    'block %i, %s: the reply is the one the comment shows, as far as the comment goes', async index => {
      const f = await fixture(1);
      const expected = shown(blocks[index]);
      expect(expected.detail.endsWith('…')).toBe(true);
      const start = expected.detail.slice(0, -1);
      for (const port of [readmePort(f), vizAsTools(f.session, { overviewMaxBytes: 16000, readPosition: f.current })]) {
        const reply = await run(blocks[index], port);
        expect(reply).toStrictEqual({ ok: false, reason: expected.reason, detail: expect.any(String) });
        expect(reply.detail.startsWith(start)).toBe(true);
        expect(reply.detail.length).toBeGreaterThan(start.length);
      }
    });
});
