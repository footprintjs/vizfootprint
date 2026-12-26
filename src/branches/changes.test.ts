/**
 * What ONE commit changes ({@link changesOf}): the one owner of "which keys does it touch, and what stands there
 * afterwards". `keysOf` and the fold of a path both read it.
 */
import { describe, expect, it } from 'vitest';
import type { CommitRecord } from '../log/index.js';
import { changesOf, foldStateAt, keyOf, keysOf } from './fold.js';

const rec = (over: Partial<CommitRecord>): CommitRecord => ({
  id: 'c7',
  parent: null,
  viewId: 'bar',
  actorMeta: { actor: 'user' },
  kind: 'point',
  field: 'category',
  value: 'Formal',
  clientViewIds: ['bar'],
  predicateSQL: '',
  cause: { requestedBy: 'user', computedBy: 'user' },
  ts: 0,
  ...over,
});

const link = { source: 'a', target: 'b', kind: 'crossfilter' };
const words = { kind: 'text', text: 'Hello' };

/** Every shape a commit has, with what it changes. */
const SHAPES: readonly [string, Partial<CommitRecord>, readonly (readonly [string, unknown])[]][] = [
  ['a pick', {}, [['selection:bar', { kind: 'selection', viewId: 'bar', clause: { kind: 'point', field: 'category', value: 'Formal' }, commitId: 'c7' }]]],
  ['a pick of several columns', { kind: 'cell', field: 'x × y', fields: ['x', 'y'], value: ['p', null] }, [['selection:bar', { kind: 'selection', viewId: 'bar', clause: { kind: 'cell', field: 'x × y', value: ['p', null], fields: ['x', 'y'] }, commitId: 'c7' }]]],
  ['the clear of a pick', { kind: 'interval', value: null }, [['selection:bar', undefined]]],
  ['a clear of several picks', { viewId: 'selections:clear', field: '*', value: null, clears: [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: 'map', kind: 'interval', field: 'n' }] } as Partial<CommitRecord>, [['selection:bar', undefined], ['selection:map', undefined]]],
  ['an older pick on a view of that name', { viewId: 'selections:clear' }, [['selection:selections:clear', { kind: 'selection', viewId: 'selections:clear', clause: { kind: 'point', field: 'category', value: 'Formal' }, commitId: 'c7' }]]],
  ['an axis', { viewId: 'encoding:scatter', field: 'x', value: 'age' }, [['encoding:scatter:x', { kind: 'encoding', viewId: 'scatter', channel: 'x', field: 'age', commitId: 'c7' }]]],
  ['two axes at once', { viewId: 'encoding:scatter', field: '*', value: { x: 'age', y: 'n' } }, [['encoding:scatter:x', { kind: 'encoding', viewId: 'scatter', channel: 'x', field: 'age', commitId: 'c7' }], ['encoding:scatter:y', { kind: 'encoding', viewId: 'scatter', channel: 'y', field: 'n', commitId: 'c7' }]]],
  ['a link', { viewId: 'link:a|crossfilter|b', value: link }, [['link:a|crossfilter|b', { kind: 'link', edgeId: 'a|crossfilter|b', link, commitId: 'c7' }]]],
  ['a link taken back', { viewId: 'link:a|crossfilter|b', value: null }, [['link:a|crossfilter|b', undefined]]],
  ['words', { viewId: 'prose:bar', field: 'title', value: words }, [['prose:bar:title', { kind: 'prose', viewId: 'bar', slot: 'title', record: words, commitId: 'c7' }]]],
  ['words taken back', { viewId: 'prose:bar', field: 'title', value: null }, [['prose:bar:title', undefined]]],
  ['an analysis', { viewId: 'analysis:link', field: 'link', value: { id: 'link', table: 'data' } }, [['analysis:link', { kind: 'analysis', analysisId: 'link', field: 'link', value: { id: 'link', table: 'data' }, commitId: 'c7' }]]],
  ['a note', { viewId: 'annotation:user' }, []],
  ['the registration of a chart', { viewId: 'chart:c1', field: '__chart__' }, []],
  ['a layout act', { viewId: 'layout:dashboard' }, []],
  ['a bookmark of an old log', { viewId: 'bookmark:1' }, []],
];

describe('what one commit changes', () => {
  it.each(SHAPES)('%s', (_name, over, changes) => {
    const commit = rec(over);
    expect(changesOf(commit)).toEqual(changes);
    expect(keysOf(commit)).toEqual(changes.map(([key]) => key));
  });

  it('has one key of its own, `keyOf`, or none: a clear of several picks touches one key of each view', () => {
    for (const [name, over, changes] of SHAPES) {
      const own = name === 'two axes at once' ? 'encoding:scatter:*' : changes.length === 1 ? changes[0]![0] : null;
      expect(keyOf(rec(over)), name).toBe(own);
    }
  });

  it('is what the fold of a path is made of, one commit after the other', () => {
    const path = SHAPES.map(([, over], at) => rec({ ...over, id: `c${at}`, parent: at === 0 ? null : `c${at - 1}` }));
    const standing = new Map<string, unknown>();
    for (const commit of path) {
      for (const [key, entry] of changesOf(commit)) {
        if (entry === undefined) standing.delete(key);
        else standing.set(key, entry);
      }
      expect(foldStateAt(path, commit.id)).toEqual(standing);
    }
    expect([...standing.keys()]).toEqual(['selection:selections:clear', 'encoding:scatter:x', 'encoding:scatter:y', 'analysis:link']);
  });
});
