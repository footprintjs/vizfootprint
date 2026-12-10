/**
 * The column "reaches the agent" names a linked chart only where the row of the selection that
 * changed it SAYS the link reached it: that source's `reaches` with the response its clause now
 * has there, or that cleared source's `released` when the chart only lost its clause. The chart's
 * id said anywhere else, or on another selection's row, is not that.
 */
import { describe, expect, it } from 'vitest';
import { judgeAsked, judgeReaches, judgeRecorded, type Reach, type RecordNow } from './judge.js';

const quiet = { status: 'ready', acts: [] } as const;
const ready = { status: 'ready', entries: [] } as const;
const delta = (parts: Record<string, unknown>): Record<string, unknown> => ({ ok: true, since: { served: 'delta' }, ...parts });
const judged = (parts: Record<string, unknown>, linked: Reach[]) => judgeReaches(delta(parts), quiet, quiet, ready, [], linked, 0);
const products = (from: string, response: string, overall = response): Reach => ({ viewId: 'products', response: overall, sources: [{ from, response }] });

describe('a linked chart is named on the row of the selection that changed it, never by its id alone', () => {
  it('the changed source\'s row lists the chart with the response its clause now has', () => {
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'highlight', how: 'direct' }] }] }, [products('sizes', 'highlight')]).is).toBe('yes');
    // a chart two sources reach answers `filter+highlight`; the one that changed is judged on its own row
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'filter', 'filter+highlight')]).is).toBe('yes');
  });

  it('the id said elsewhere, or with another response, does not name it', () => {
    expect(judged({ links: { edges: [{ source: 'sizes', target: 'products' }] }, activeSelections: [{ viewId: 'sizes' }] }, [products('sizes', 'highlight')]).is).toBe('no');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'highlight')]).is).toBe('no');
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [products('sizes', 'highlight')]).is).toBe('no');
  });

  it('a chart that only lost a source\'s clause is named by that source\'s `released`, and not by a `reaches` entry', () => {
    expect(judged({ clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [products('sizes', 'cleared')]).is).toBe('yes');
    expect(judged({ activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] }, [products('sizes', 'cleared')]).is).toBe('no');
  });

  it('another selection\'s row naming the chart does not count: the review\'s case, where only the unchanged `regions` row names it', () => {
    const verdict = judged({
      activeSelections: [
        { viewId: 'regions', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] },
        { viewId: 'sizes' },
      ],
    }, [products('sizes', 'filter')]);
    expect(verdict.is).toBe('no');
    expect(verdict.evidence).toContain('linked charts not named: products (sizes: filter)');
  });

  it('every changed source must name the chart; a source with no row at all names nothing', () => {
    const both: Reach = { viewId: 'products', response: 'filter', sources: [{ from: 'regions', response: 'filter' }, { from: 'sizes', response: 'cleared' }] };
    const named = { activeSelections: [{ viewId: 'regions', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    expect(judged(named, [both]).is).toBe('no');
    expect(judged(named, [both]).evidence).toContain('products (sizes: cleared, no row)');
    expect(judged({ ...named, clearedSelections: [{ viewId: 'sizes', released: ['products'] }] }, [both]).is).toBe('yes');
  });

  it('the newest row for a source is the one judged', () => {
    const older = { activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    const newer = { activeSelections: [{ viewId: 'sizes' }] };
    expect(judgeReaches(delta({ a: older, b: newer }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0).is).toBe('no');
    expect(judgeReaches(delta({ a: newer, b: older }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0).is).toBe('yes');
  });

  it('a source whose row is gone (a seek or an undo took the selection away) is named by the row the agent held, only when its list moved', () => {
    const held = { activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
    const gone = products('sizes', 'cleared');
    const moved = judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [gone], 0, held);
    expect(moved.is).toBe('yes');
    expect(moved.evidence).toContain('(sizes: the row is gone, and the row held before lists them)');
    // the list did not move: the agent has no news that the row went, so the held row says nothing
    expect(judgeReaches(delta({ filters: [] }), quiet, quiet, ready, [], [gone], 0, held).is).toBe('no');
    // the held row did not list the chart (the review's mutant: only the oldest selection keeps `reaches`)
    const bare = judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [gone], 0, { activeSelections: [{ viewId: 'sizes' }] });
    expect(bare.is).toBe('no');
    expect(bare.evidence).toContain('sizes: cleared, its row gone and the held row does not list it');
    // a held row answers only for a chart the selection no longer reaches, never for one it now reaches
    expect(judgeReaches(delta({ activeSelections: [] }), quiet, quiet, ready, [], [products('sizes', 'filter')], 0, held).is).toBe('no');
  });
});

describe('a chart a filter reaches: the agent reads the rows it keeps, as its window counts them', () => {
  const named = { activeSelections: [{ viewId: 'sizes', reaches: [{ view: 'products', response: 'filter', how: 'direct' }] }] };
  const counted = (rowCount: number | null): Reach => ({ ...products('sizes', 'filter'), rowCount });
  const viewsHeld = { views: [{ viewId: 'sizes' }, { viewId: 'products', rowCount: 9 }] };

  it('read off the `views` the agent holds after `since`: a by-id overlay, a list served whole, or the held list when `views` did not move', () => {
    const overlay = { delta: 'by-id', by: 'viewId', order: ['sizes', 'products'], changed: [{ viewId: 'products', rowCount: 4 }] };
    const read = judgeReaches(delta({ ...named, views: overlay }), quiet, quiet, ready, [], [counted(4)], 0, viewsHeld);
    expect(read.is).toBe('yes');
    expect(read.evidence).toContain('row counts read: products 4');
    expect(judgeReaches(delta({ ...named, views: [{ viewId: 'products', rowCount: 4 }] }), quiet, quiet, ready, [], [counted(4)], 0, viewsHeld).is).toBe('yes');
    expect(judgeReaches(delta(named), quiet, quiet, ready, [], [counted(9)], 0, viewsHeld).is).toBe('yes');
    // served whole: the answer's own `views`, never the held list
    const whole = { ok: true, ...named, views: [{ viewId: 'products', rowCount: 4 }] };
    expect(judgeReaches(whole, { status: 'ready', acts: [{ id: 'x', kind: 'filter', by: 'user' }] }, quiet, ready, [], [counted(4)], 0, viewsHeld).is).toBe('yes');
  });

  it('a count the agent does not hold, or holds stale, is not read; where the window refuses, no count is owed', () => {
    const stale = judgeReaches(delta(named), quiet, quiet, ready, [], [counted(4)], 0, viewsHeld);
    expect(stale.is).toBe('no');
    expect(stale.evidence).toContain('row counts not read: products (read 9, its window counts 4)');
    const none = judgeReaches(delta({ ...named, views: { delta: 'by-id', by: 'viewId', order: ['sizes'], changed: [] } }), quiet, quiet, ready, [], [counted(4)], 0, viewsHeld);
    expect(none.evidence).toContain('products (read none, its window counts 4)');
    const refused = judgeReaches(delta({ ...named, views: [{ viewId: 'products' }] }), quiet, quiet, ready, [], [counted(null)], 0);
    expect(refused.is).toBe('yes');
    expect(refused.evidence).toContain('row counts read: products none (its window refuses)');
    expect(judgeReaches(delta({ ...named, views: [{ viewId: 'products', rowCount: 3 }] }), quiet, quiet, ready, [], [counted(null)], 0).evidence).toContain('products (read 3, its window refuses)');
    // a chart no filter reaches owes no count, and says nothing about counts
    expect(judged(named, [products('sizes', 'filter')]).evidence).not.toContain('row count');
  });

  it('where the window marks its rows as replaced since, no count is owed: the agent reads none, and the `time` it holds names the table', () => {
    const replaced: Reach = { ...products('sizes', 'filter'), notJudged: ['sales'] };
    const fact = { viewingPast: true, notJudged: [{ table: 'sales', reason: 'data-replaced' }] };
    const told = judgeReaches(delta({ ...named, views: [{ viewId: 'products' }], time: fact }), quiet, quiet, ready, [], [replaced], 0);
    expect(told.is).toBe('yes');
    expect(told.evidence).toContain('row counts not judged: products (time.notJudged: sales replaced since)');
    // `time` did not move: the one held before answers
    expect(judgeReaches(delta({ ...named, views: [{ viewId: 'products' }] }), quiet, quiet, ready, [], [replaced], 0, { time: fact }).is).toBe('yes');
    const counts = judgeReaches(delta({ ...named, views: [{ viewId: 'products', rowCount: 3 }], time: fact }), quiet, quiet, ready, [], [replaced], 0);
    expect(counts.is).toBe('no');
    expect(counts.evidence).toContain('row counts not read: products (read 3, not judged: sales was replaced since)');
    const untold = judgeReaches(delta({ ...named, views: [{ viewId: 'products' }], time: { viewingPast: true } }), quiet, quiet, ready, [], [replaced], 0);
    expect(untold.is).toBe('no');
    expect(untold.evidence).toContain('products (no count, and time.notJudged does not name sales)');
  });
});

describe('a person\'s yes or no on an act an agent asked for is a record that names the person', () => {
  const none: RecordNow = { commits: [], bookmarks: [], saved: [], events: [], gaps: [], journal: [] };
  const commit = (id: string, approval?: Record<string, unknown>): string =>
    JSON.stringify({ id, cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'the South' }, ...(approval === undefined ? {} : { approval }) });
  const gap = (detail: string, code = 'declined'): string => JSON.stringify({ code, op: 'select', detail, target: 'regions', ts: 1 });

  it('a commit the person approved names the person beside who asked; one nobody approved names only the agent', () => {
    const approved = judgeRecorded(none, { ...none, commits: [commit('s1', { by: 'user', approver: 'the analyst' })] }, false, ['"approval":{"by":"user"'], false);
    expect(approved).toEqual({ is: 'yes', evidence: '1 commit by agent, approved by user, with the reason; opt-in journal: nothing' });
    const bare = judgeRecorded(none, { ...none, commits: [commit('s1')] }, false, [], false);
    expect(bare).toEqual({ is: 'no', evidence: '1 commit by agent, with the reason; an entry names agent, not the person; opt-in journal: nothing' });
    // an approval that names another actor is not the person's
    expect(judgeRecorded(none, { ...none, commits: [commit('s1', { by: 'agent' })] }, false, [], false).is).toBe('no');
  });

  it('every commit the gesture adds has to hold the yes: one without it still names only the agent', () => {
    const some = judgeRecorded(none, { ...none, commits: [commit('s1', { by: 'user' }), commit('s2')] }, false, [], false);
    expect(some).toEqual({ is: 'no', evidence: '2 commits by agent, some approved by user, with the reason; an entry names agent, not the person; opt-in journal: nothing' });
    expect(judgeRecorded(none, { ...none, commits: [commit('s1', { by: 'user' }), commit('s2', { by: 'user' })] }, false, [], false).is).toBe('yes');
  });

  it('a no leaves no commit: its `declined` row says who declined and quotes the reason', () => {
    const declined = judgeRecorded(none, { ...none, gaps: [gap('declined by user ("the analyst"): "not the South"')] }, true, ['declined by user', 'not the South'], false);
    expect(declined).toEqual({ is: 'yes', evidence: 'gap declined, by user, with the reason; opt-in journal: nothing' });
    // the row has to hold what the table's row names
    const other = judgeRecorded(none, { ...none, gaps: [gap('declined by user: "too wide"')] }, true, ['not the South'], false);
    expect(other).toEqual({ is: 'no', evidence: 'gap declined, by user, with the reason; the entry does not hold: not the South; opt-in journal: nothing' });
    // no reason kept where the door was handed one
    const bare = judgeRecorded(none, { ...none, gaps: [gap('declined by user')] }, true, [], false);
    expect(bare).toEqual({ is: 'no', evidence: 'gap declined, by user, no reason; opt-in journal: nothing' });
    expect(judgeRecorded(none, { ...none, gaps: [gap('declined by user')] }, false, [], false).is).toBe('yes');
  });

  it('a row another actor declined, or a refusal of another code, is not the person\'s record', () => {
    expect(judgeRecorded(none, { ...none, gaps: [gap('declined by agent: "not now"')] }, false, [], false)).toEqual({ is: 'no', evidence: 'gap declined; opt-in journal: nothing' });
    expect(judgeRecorded(none, { ...none, gaps: [gap('declined by user', 'guard-failed')] }, false, [], false)).toEqual({ is: 'no', evidence: 'gap guard-failed; opt-in journal: nothing' });
  });
});

describe('a person answers on the screen (judgeAsked): every way it is not so is a no', () => {
  const screen = { 'chart regions': 'a', 'commit log': 'x' };
  const moved = { 'chart regions': 'b', 'commit log': 'y' };
  const waited = ['says Waiting for a yes or a no before the act on the bar', 'asked'];
  const theirs = { by: 'user', approver: 'the analyst' } as const;
  const yes = { pointer: [...waited, 'press'], landedBeforeAnswer: false, landed: 1, approvals: [theirs], answer: { approval: theirs }, result: { ok: true, shown: { status: 'pressed' } } };
  const no = { pointer: [...waited, 'says Declined: the act was not performed'], landedBeforeAnswer: false, landed: 0, approvals: [], answer: { decline: { by: 'user' } }, result: { ok: false, reason: 'DECLINED', shown: { status: 'declined' } } };

  it('a yes and a no, as onScreen draws them, are yes', () => {
    expect(judgeAsked(yes, screen, moved).is).toBe('yes');
    expect(judgeAsked(no, screen, screen).is).toBe('yes');
  });

  it.each([
    ['never asked', { ...yes, pointer: ['press'] }, moved],
    ['asked with no wait at the place', { ...yes, pointer: ['asked', 'press'] }, moved],
    ['landed before the answer', { ...yes, landedBeforeAnswer: true }, moved],
    ['a yes with no press', { ...yes, pointer: waited }, moved],
    ['a yes that landed nothing', { ...yes, landed: 0 }, moved],
    ['a yes that changed no part', yes, screen],
    ['a no with a press', { ...no, pointer: [...no.pointer, 'press'] }, screen],
    ['a no that landed', { ...no, landed: 1 }, screen],
    ['a no the pointer does not say', { ...no, pointer: waited }, screen],
    ['a yes whose commit carries no approval', { ...yes, approvals: [undefined] }, moved],
    ['a yes whose commit carries the agent\'s approval', { ...yes, approvals: [{ by: 'agent', approver: 'the analyst' }] }, moved],
    ['a yes whose commit carries another approver', { ...yes, approvals: [{ by: 'user', approver: 'someone else' }] }, moved],
    ['a yes the row gives by the agent, carried as given', { ...yes, approvals: [{ by: 'agent' }], answer: { approval: { by: 'agent' } } }, moved],
    ['a yes of two commits, one without the approval', { ...yes, landed: 2, approvals: [theirs, undefined] }, moved],
  ] as const)('%s: no', (_, asked, after) => {
    expect(judgeAsked(asked, screen, after).is).toBe('no');
  });
});
