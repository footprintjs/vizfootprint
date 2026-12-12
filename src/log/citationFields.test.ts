import { describe, expect, it } from 'vitest';
import { CauseSelectionSession, deserializeLog, parseCommitLog, replayLog, serializeLog, type CommitInput } from './log.js';

const point: CommitInput = {
  id: 's1', parent: null, viewId: 'chart~bars', actorMeta: { actor: 'user' }, kind: 'point',
  field: 'category', value: 'B', cause: { requestedBy: 'user', computedBy: 'user' },
};
const pointSource = JSON.stringify(['rev-2', 'main', 'detail']);
const plain = new CauseSelectionSession().commit(point).record;

describe('portable citation evidence', () => {
  it('keeps the point source and original bookmark targets through a wire and replay round trip', () => {
    const log = new CauseSelectionSession();
    const source = log.commit({
      ...point, pointSource, data: { detail: 'version-1' }, resources: { legend: 'v2' }, extents: { detail: 6 },
    }).record;
    const targets = { b1: 's1', b2: 's1' };
    const note = log.commit({
      ...point, id: 's2', parent: source.id, viewId: 'prose:note:n1', field: 'caption',
      value: { text: 'See B', refs: [{ span: [4, 5], bookmark: 'b1' }] }, bookmarkTargets: targets,
    }).record;
    expect(note.bookmarkTargets).not.toBe(targets);
    targets.b1 = 's3';
    expect(note.bookmarkTargets?.b1).toBe('s1');
    const json = serializeLog(log.records);
    const parsed = deserializeLog(json);
    expect(serializeLog(parsed)).toBe(json);
    for (const records of [log.records, parsed, replayLog(json).records, replayLog(parsed).records]) {
      expect(records[0]?.pointSource).toBe(pointSource);
      expect(records[0]?.data).toEqual({ detail: 'version-1' });
      expect(records[0]?.resources).toEqual({ legend: 'v2' });
      expect(records[0]?.extents).toEqual({ detail: 6 });
      expect(records[0]).not.toHaveProperty('bookmarkTargets');
      expect(records[1]).not.toHaveProperty('pointSource');
      expect(records[1]?.bookmarkTargets).toEqual({ b1: 's1', b2: 's1' });
      expect(Object.isFrozen(records[1]?.bookmarkTargets)).toBe(true);
    }
  });

  it('keeps old commits byte-identical and distinguishes an explicit empty map', () => {
    const empty = new CauseSelectionSession().commit({ ...point, pointSource: undefined, bookmarkTargets: undefined }).record;
    expect(serializeLog([empty])).toBe(serializeLog([plain]));
    const json = serializeLog([plain]);
    for (const rec of [plain, deserializeLog(json)[0], replayLog(json).records[0]]) {
      expect(rec).not.toHaveProperty('pointSource');
      expect(rec).not.toHaveProperty('bookmarkTargets');
    }
    const marked = new CauseSelectionSession().commit({ ...point, bookmarkTargets: {} }).record;
    expect(replayLog(serializeLog([marked])).records[0]?.bookmarkTargets).toEqual({});
  });

  it('copies own data keys including __proto__ without giving the copy a new prototype', () => {
    const targets = Object.assign(Object.create(null) as Record<string, string>, { ['__proto__']: 's1' });
    const parsed = parseCommitLog([{ ...plain, bookmarkTargets: targets }]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) throw Error('missing rebuilt map');
    const map = parsed.records[0]!.bookmarkTargets!;
    targets.__proto__ = 's3';
    expect(Object.getPrototypeOf(map)).toBe(Object.prototype);
    expect(Object.isFrozen(map)).toBe(true);
    expect(JSON.stringify(map)).toBe('{"__proto__":"s1"}');
  });

  it('refuses malformed values before registering the source, and refuses the same input on read', () => {
    const log = new CauseSelectionSession();
    for (const [key, values] of [
      ['pointSource', ['', null, 1, {}]],
      ['bookmarkTargets', [null, [], 1, new Map(), { b1: 2 }, { [Symbol('s')]: 's1' },
        Object.defineProperty({}, 'b1', { value: 's1' }),
        new Proxy({}, { ownKeys() { throw Error('cannot read'); } }),
        new Proxy({}, { ownKeys: () => ['gone'] }),
      ]],
    ] as const) {
      for (const value of values) {
        expect(() => log.commit({ ...point, [key]: value })).toThrow(key);
        expect(parseCommitLog([{ ...plain, [key]: value }])).toEqual({ ok: false, problems: [expect.stringContaining(key)] });
      }
      expect(parseCommitLog([{ ...plain, [key]: undefined }]).ok).toBe(false);
    }
    expect(log.records).toHaveLength(0);
    expect(log.registry.has(point.viewId)).toBe(false);
  });

  it('never runs accessors to obtain a stamp or a bookmark target', () => {
    let calls = 0;
    const getter = { enumerable: true, get() { calls++; return 's1'; } };
    for (const key of ['pointSource', 'bookmarkTargets']) {
      expect(parseCommitLog([Object.defineProperty({ ...plain }, key, getter)]).ok).toBe(false);
      expect(parseCommitLog([Object.defineProperty({ ...plain }, key, { value: 's1' })]).ok).toBe(false);
    }
    const bookmarkTargets = Object.defineProperty({}, 'b1', getter);
    expect(parseCommitLog([{ ...plain, bookmarkTargets }]).ok).toBe(false);
    expect(() => new CauseSelectionSession().commit({ ...point, bookmarkTargets })).toThrow('bookmarkTargets');
    expect(calls).toBe(0);
  });
});
