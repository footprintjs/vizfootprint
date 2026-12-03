/**
 * `./rowCount.ts` on its own, over a port the test writes: when a count is
 * served, when it is left out, and when it is kept. The real path is
 * `./rowCount.session.test.ts`; this file holds each branch to one answer.
 */
import { describe, expect, it } from 'vitest';
import { RowCounts, columnsOncePerVersion, countOf, reachedViews, type RowCountPort } from './rowCount.js';
import type { ViewReach, ViewReachRefused } from './viewReadTypes.js';

const REACH = { ok: true, table: 't', provider: {} as never, version: 'first', sorted: false, columns: [], clauses: [], filters: [] } as unknown as ViewReach;
const REFUSED: ViewReachRefused = { ok: false, reason: 'frame', rejected: 'a frame' };

interface Script {
  key?: () => string;
  reached?: readonly string[];
  reach?: (viewId: string) => ViewReach | ViewReachRefused;
  count?: (viewId: string) => number | 'refused';
  version?: () => string | null;
}
function port(script: Script = {}): RowCountPort & { asked: string[] } {
  const asked: string[] = [];
  let current = '';
  return {
    asked,
    key: script.key ?? (() => 'here'),
    reachedByFilter: (viewId) => (script.reached ?? ['B']).includes(viewId),
    reach: async (viewId) => {
      current = viewId;
      return script.reach?.(viewId) ?? REACH;
    },
    count: async () => {
      asked.push(current);
      const n = script.count?.(current) ?? 3;
      return n === 'refused' ? { ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection' } : { sql: '', count: n };
    },
    versionOf: script.version ?? (() => 'first'),
  };
}

describe('countOf: a count, or nothing wherever the window would not answer', () => {
  it('serves the engine\'s count, a 0 included', async () => {
    expect(await countOf(port(), 'B')).toBe(3);
    expect(await countOf(port({ count: () => 0 }), 'B')).toBe(0);
  });

  it('leaves it out when the read is refused, the columns could not be read, the engine refuses, or the version moved during the read', async () => {
    expect(await countOf(port({ reach: () => REFUSED }), 'B')).toBeUndefined();
    expect(await countOf(port({ reach: () => ({ ...REACH, columns: { rejected: 'no description' } }) }), 'B')).toBeUndefined();
    expect(await countOf(port({ count: () => 'refused' }), 'B')).toBeUndefined();
    expect(await countOf(port({ version: () => 'second' }), 'B')).toBeUndefined();
  });
});

describe('RowCounts: one position kept, only numbers kept', () => {
  it('counts only the views a filter reaches, in the order given; the reach is asked before, and without, any count', async () => {
    const p = port({ reached: ['C', 'A'] });
    const reached = reachedViews(['A', 'B', 'C'], p);
    expect(reached).toEqual(['A', 'C']);
    expect(p.asked).toEqual([]);
    expect([...(await new RowCounts().read(reached, p))]).toEqual([['A', 3], ['C', 3]]);
    expect(p.asked).toEqual(['A', 'C']);
  });

  it('a second read at the same key asks nothing; a read at another key asks again', async () => {
    let key = 'one';
    const p = port({ key: () => key, reached: ['A', 'B'] });
    const counts = new RowCounts();
    await counts.read(['A', 'B'], p);
    await counts.read(['A', 'B'], p);
    expect(p.asked).toEqual(['A', 'B']);
    key = 'two';
    await counts.read(['A', 'B'], p);
    expect(p.asked).toEqual(['A', 'B', 'A', 'B']);
  });

  it('a view not judged is left out and asked again next read; a count read while the key moved is served but not kept', async () => {
    let refuse = true;
    const p = port({ count: () => (refuse ? 'refused' : 4) });
    const counts = new RowCounts();
    expect((await counts.read(['B'], p)).size).toBe(0);
    await counts.read(['B'], p);
    refuse = false;
    expect([...(await counts.read(['B'], p))]).toEqual([['B', 4]]);
    expect(p.asked.length).toBe(3);

    // the data moves while the first count is out (the key turns `b`), and is back at `a` for the second read
    let key = 'a';
    let moves = true;
    const moving = port({ key: () => key, count: () => {
      if (moves) key = 'b';
      return 3;
    } });
    const kept = new RowCounts();
    expect([...(await kept.read(['B'], moving))]).toEqual([['B', 3]]);
    key = 'a';
    moves = false;
    expect([...(await kept.read(['B'], moving))]).toEqual([['B', 3]]);
    expect(moving.asked).toEqual(['B', 'B']); // the first count was not kept, so the second read at `a` asked again
    expect([...(await kept.read(['B'], moving))]).toEqual([['B', 3]]);
    expect(moving.asked).toEqual(['B', 'B']); // the second was, so a third read at `a` asks nothing
  });
});

describe('columnsOncePerVersion: one reading per table and version', () => {
  it('reads a table once per version, and again when the version moves', async () => {
    let version: string | null = 'first';
    const reads: string[] = [];
    const columnsOf = columnsOncePerVersion(async (table) => {
      reads.push(`${table}@${String(version)}`);
      return [{ name: 'x', type: 'number' }];
    }, () => version);
    await columnsOf('t');
    await columnsOf('t');
    await columnsOf('u');
    version = null;
    await columnsOf('t');
    expect(reads).toEqual(['t@first', 'u@first', 't@null']);
  });
});
