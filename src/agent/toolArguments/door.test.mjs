/**
 * A tool takes only the arguments it lists.
 *
 * Every input schema a menu serves says `additionalProperties: false`. Before
 * this folder the agent port did not hold a caller to it, and two tools spread
 * the caller's arguments into a `dispatch`, so a `verb` among them replaced the
 * tool's own.
 *
 * CASE TABLE 1: door x tool. "sentence" is the refusal `refusal.ts` writes
 * (`PAYLOAD_INVALID`, the unlisted names, the names the tool takes).
 *
 * | door                         | tool                                   | reaches `vizAsTools · call` | an unlisted argument, before         | now                              |
 * |------------------------------|----------------------------------------|-----------------------------|--------------------------------------|----------------------------------|
 * | agent port                   | whats_here                             | yes                         | ignored, the overview served         | refused, sentence                |
 * | agent port                   | dispatch                               | yes                         | ignored, the act landed              | refused, sentence                |
 * | agent port                   | declare_analysis, why, paths, compare, propose_chart | yes           | ignored, the tool ran                | refused, sentence                |
 * | agent port                   | fork, bookmark                         | yes                         | OBEYED: spread into `dispatch`, so `verb` chose the act | refused, sentence; and built by name |
 * | agent port, `acts`           | whats_here `{ of: ['acts'] }`          | yes, its own check first    | refused `{ status: 'unavailable' }`  | the same                         |
 * | agent port, `overviewMaxBytes` | whats_here                           | yes, its own branch         | refused `OVERVIEW_REPLY_UNAVAILABLE` | the same code (the reply must fit the byte cap) |
 * | agent port, `pathEventPaging` | paths `{ action: 'events' }`          | yes, its own check first    | refused `PATH_EVENTS_UNAVAILABLE`    | the same code                    |
 * | agent port, `pathEventPaging` | paths with no own `action` value      | yes, its own check first    | refused `PATH_EVENTS_UNAVAILABLE`    | the same code                    |
 * | agent port, `pathEventPaging` | paths, any other action               | yes                         | ignored                              | refused, sentence (`after` and `max` are listed on this port only) |
 * | agent port, `selectionHistory` | selection_changes                    | yes, its own branch         | refused in one fixed sentence        | the same                         |
 * | MCP server                   | every tool above                       | yes (`selection_changes`: its own reader) | as the agent port       | as the agent port                |
 * | browser tools                | whats_here, paths                      | yes, with arguments it builds itself | refused `unavailable`       | the same                         |
 * | point approval port          | whats_here, why, compare               | yes                         | ignored                              | refused, sentence                |
 * | point approval port          | dispatch                               | no, its own check           | refused `POINT_APPROVAL_UNAVAILABLE`; a Proxy that throws escaped the call | refused the same way; nothing escapes |
 * | walk selection reader        | whats_here, selection_value            | no, JSON text, its own check | refused `WALK_SELECTION_UNAVAILABLE` | the same                        |
 * | recent acts                  | recent_acts                            | no, JSON text, its own check | refused `unavailable`               | the same                         |
 *
 * The three rows that keep their code have their own words too, written since
 * in `../overviewBudget/refusal.ts`: a caller whose grant stands is told which
 * argument is not taken, in `detail`, and a caller with no grant gets the code
 * alone (`../overviewBudget/README.md`, "A refusal says why").
 *
 * CASE TABLE 2: what stands in place of the arguments (agent port).
 *
 * | value                                              | before                                         | now                                   |
 * |----------------------------------------------------|------------------------------------------------|---------------------------------------|
 * | `undefined`                                        | a call with no arguments                       | the same                              |
 * | `null`                                             | read as `{}`                                   | refused in words                      |
 * | an array, string, number, boolean, function        | read like an object (`whats_here` served)      | refused in words                      |
 * | a plain object of another realm (`vm`, an iframe)  | served                                         | the same                              |
 * | a class instance, a `Map`, a `Date`                | its own and inherited names read               | refused in words                      |
 * | an object made with `Object.create({ names })`     | the inherited names READ and obeyed            | refused in words (not a plain object) |
 * | an object whose prototype has no prototype         | the inherited names READ and obeyed            | served; the inherited names not read  |
 * | an own key `__proto__` or `constructor`            | ignored                                        | refused: not listed                   |
 * | a getter under a listed name                       | the getter ran; its throw left `call`          | refused in words; the getter never runs |
 * | a Proxy whose traps throw, a revoked Proxy         | the throw left `call`                          | refused in words                      |
 * | a non-enumerable property                          | read when named like an argument               | not an argument: not read, not handed on |
 * | a symbol key                                       | never read                                     | the same: not an argument             |
 *
 * CASE TABLE 3: `dispatch`, verb x argument, is in this folder's README. The
 * schema is one object over all verbs and says in prose only which argument
 * belongs to which verb, so this change holds the top level; "an argument its
 * verb does not read is refused" is a second job.
 */
import { runInNewContext } from 'node:vm';
import { afterAll, describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { openDoors, sessionState } from './doors.coverage.helpers.mjs';

const doors = await openDoors();
afterAll(() => { for (const door of doors) door.close?.(); });
const door = (name) => doors.find((entry) => entry.door === name);

/** Read the four things the audit named, and the gap ledger, straight off the session. */
async function landed(session) {
  return {
    commits: session.log.records.length,
    annotations: session.log.records.filter((record) => record.viewId.startsWith('annotation:')).length,
    pathEvents: (await session.overview()).paths.events.length,
    bookmarks: session.bookmarks().length,
    gaps: session.gaps().length,
  };
}

const AUDIT = [
  ['viz.bookmark', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', label: 'x' }, '"verb", "viewId", "field", "value"', 'label, intent'],
  ['viz.fork', { verb: 'annotate', target: 'bar', note: 'hi' }, '"verb", "target", "note"', 'fromCommitId, intent'],
];

describe('the two inputs of the audit', () => {
  it.each(AUDIT)('%s %j lands nothing through the agent port', async (name, args, named, takes) => {
    const { session, call, state } = door('agent port');
    const before = await landed(session);
    const whole = await state();
    expect(await call(name, args)).toEqual({
      ok: false, reason: 'PAYLOAD_INVALID',
      detail: `${name} does not take the arguments ${named}. It takes only: ${takes}. The call was refused and nothing was changed.`,
    });
    expect(await landed(session)).toEqual(before);
    expect(await state()).toBe(whole);
  });

  it.each(AUDIT)('%s %j lands nothing through the MCP server', async (name, args) => {
    const { session, call, state } = door('MCP server');
    const before = await landed(session);
    const whole = await state();
    expect(await call(name, args)).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(await landed(session)).toEqual(before);
    expect(await state()).toBe(whole);
  });

  it('the same tools, with the arguments they list, do their own act and no other', async () => {
    const { session, call } = door('agent port, names: api-safe');
    const before = await landed(session);
    expect(await call('bookmark', { label: 'x', intent: 'mark this' })).toMatchObject({ ok: true, verb: 'bookmark', bookmark: { label: 'x' } });
    expect(await landed(session)).toEqual({ ...before, bookmarks: before.bookmarks + 1 });
    expect(await call('fork', { fromCommitId: 's1' })).toMatchObject({ ok: true, verb: 'fork' });
    expect(await landed(session)).toMatchObject({ commits: before.commits, annotations: before.annotations });
  });

  it('the wider fault: `dispatch` and `compare` no longer take a name they do not list', async () => {
    const { session, call } = door('agent port, namespace "lab one"');
    const before = await landed(session);
    const dispatched = await call('lab_one.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', bogus: 1, constructor: 'x' });
    expect(dispatched.detail).toContain('does not take the arguments "bogus", "constructor".');
    const compared = await call('lab_one.compare', { a: 's1', b: 's1', c: 1 });
    expect(compared.detail).toBe('lab_one.compare does not take the argument "c". It takes only: a, b. The call was refused and nothing was changed.');
    expect(await landed(session)).toEqual(before);
  });
});

describe('what a refused call leaves behind', () => {
  it('nothing: no gap row, and the caller\'s names reach the reply only, cut to a stated length', async () => {
    const { session, call, state } = door('agent port');
    const before = await state();
    const long = 'n'.repeat(1_000_000);
    const many = Object.fromEntries(Array.from({ length: 50_000 }, (_, index) => ['k' + index, index]));
    const result = await call('viz.bookmark', { [long]: 1, 'quote" and\nline': 2, '\ud83d': 3, ...many, label: 'x' });
    expect(result.detail).toBe(
      'viz.bookmark does not take the arguments ' +
      `"${'n'.repeat(60)}" (the first 60 of 1000000 characters), "quote\\" and\\nline", "\\ud83d", "k0", "k1", and 49998 more. ` +
      'It takes only: label, intent. The call was refused and nothing was changed.',
    );
    expect(Object.keys(result)).toEqual(['ok', 'reason', 'detail']);
    expect(await state()).toBe(before);
    expect(session.gaps().some((gap) => gap.detail.includes('nnnn') || gap.target?.includes('nnnn'))).toBe(false);
  });

  it('an identity the host got wrong is still judged first and still files its own row, as before', async () => {
    const { session, call } = door('agent port');
    const gaps = session.gaps().length;
    const result = await call('viz.bookmark', { verb: 'select', label: 'x' }, { toolCallId: '' });
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', gap: { code: 'guard-failed', op: 'toolCall' } });
    expect(result.detail).not.toContain('does not take');
    expect(session.gaps()).toHaveLength(gaps + 1);
  });

  it('a name the menu does not serve is answered UNKNOWN_TOOL, and what came with it is not read', async () => {
    const { call, tools } = door('agent port');
    let read = false;
    const args = { get verb() { read = true; return 'select'; } };
    expect(await call('viz.no_such_tool', args)).toEqual({ ok: false, reason: 'UNKNOWN_TOOL', tools: tools.map((tool) => tool.name) });
    expect(read).toBe(false);
  });
});

describe('the names come from the menu this port serves', () => {
  it('`after` and `max` are arguments of `paths` only on a port that pages path events', async () => {
    const paging = door('agent port, overviewMaxBytes, pathEventPaging');
    const plain = door('agent port');
    const args = { action: 'list', max: 1 };
    expect(await paging.call('viz.paths', args)).toMatchObject({ ok: true });
    expect((await plain.call('viz.paths', args)).detail).toBe(
      'viz.paths does not take the argument "max". It takes only: action, name, newName, commitId, includeArchived. The call was refused and nothing was changed.',
    );
    expect((await paging.call('viz.paths', { action: 'list', bogus: 1 })).detail).toBe(
      'viz.paths does not take the argument "bogus". It takes only: action, name, newName, commitId, includeArchived, after, max. The call was refused and nothing was changed.',
    );
    // a path-event page keeps the code it refused with before and its own words, and so does a call with no `action` on this port
    expect(await paging.call('viz.paths', { action: 'events', after: 'x', max: 1, bogus: 1 })).toEqual({
      ok: false, reason: 'PATH_EVENTS_UNAVAILABLE',
      detail: 'This call does not take the argument "bogus". It takes only: action, after, max. Send it again without it.',
    });
    expect(await paging.call('viz.paths', { bogus: 1 })).toEqual({
      ok: false, reason: 'PATH_EVENTS_UNAVAILABLE', detail: expect.stringContaining('No plain `action` value could be read'),
    });
  });

  it('a caller that edits the menu it was handed does not widen what the port takes', async () => {
    const { session, port } = door('agent port');
    const menu = port.tools();
    const bookmark = menu.find((tool) => tool.name === 'viz.bookmark');
    bookmark.inputSchema.properties.verb = { type: 'string' };
    bookmark.inputSchema.additionalProperties = true;
    const before = await landed(session);
    expect((await port.call('viz.bookmark', { verb: 'select', label: 'x' })).detail).toContain('does not take the argument "verb"');
    expect(await landed(session)).toEqual(before);
    expect(port.tools().find((tool) => tool.name === 'viz.bookmark').inputSchema.properties.verb).toBeUndefined();
  });

  it('the point approval port serves the agent port\'s own reads, held the same way, and its `dispatch` in its own words', async () => {
    const { session, call, state } = door('point approval port');
    const before = await state();
    expect((await call('viz.compare', { a: 's1', b: 's1', c: 1 })).detail).toBe(
      'viz.compare does not take the argument "c". It takes only: a, b. The call was refused and nothing was changed.',
    );
    const point = { verb: 'select', viewId: 'incidents', field: 'category', value: 'B', asOf: (await call('viz.whats_here')).asOf };
    expect(await call('viz.dispatch', { ...point, label: 'x' })).toEqual({ ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' });
    // its five arguments are read as data: a getter under one of them never runs, and a Proxy that throws is refused
    let ran = false;
    const getter = Object.defineProperty({ ...point }, 'value', { get() { ran = true; return 'B'; }, enumerable: true });
    expect(await call('viz.dispatch', getter)).toEqual({ ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' });
    expect(ran).toBe(false);
    const throws = () => { throw new Error('the caller\'s code ran'); };
    expect(await call('viz.dispatch', new Proxy(point, { ownKeys: throws }))).toEqual({ ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' });
    expect(await state()).toBe(before);
    expect(session.log.records).toHaveLength(1);
  });
});

describe('what counts as an argument', () => {
  it('an inherited name, a non-enumerable property and a symbol key are not arguments: none is read or handed on', async () => {
    const session = doors[0].session;
    const port = vizAsTools(session, { as: 'agent' });
    const before = await landed(session);
    const hidden = Object.defineProperty({ label: 'kept', [Symbol('verb')]: 'select' }, 'verb', { value: 'select', enumerable: false });
    Object.defineProperty(hidden, 'viewId', { value: 'bar', enumerable: false });
    expect(await port.call('viz.bookmark', hidden)).toMatchObject({ ok: true, verb: 'bookmark', bookmark: { label: 'kept' } });
    // on `dispatch` itself the unseen `verb` is absent, so the tool's own check refuses
    const unseen = Object.defineProperty({ viewId: 'bar', field: 'category', value: 'Party' }, 'verb', { value: 'select', enumerable: false });
    expect((await port.call('viz.dispatch', unseen)).detail).toMatch(/^verb must be one of /);
    // before this change the names on a prototype were read and the selection landed
    const inherited = Object.create({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party' });
    expect((await port.call('viz.dispatch', inherited)).detail).toBe(
      'viz.dispatch takes its arguments as one plain object and received an object that is not a plain object. The call was refused and nothing was changed.',
    );
    expect(await landed(session)).toEqual({ ...before, bookmarks: before.bookmarks + 1 });
  });

  it('an object whose prototype has no prototype is served, and the names on that prototype are not read', async () => {
    const session = doors[0].session;
    const port = vizAsTools(session, { as: 'agent' });
    const before = await landed(session);
    const names = Object.create(null, { verb: { value: 'select', enumerable: true }, viewId: { value: 'bar', enumerable: true } });
    const made = Object.create(names, { label: { value: 'made over a bare prototype', enumerable: true } });
    expect(await port.call('viz.bookmark', made)).toMatchObject({ ok: true, verb: 'bookmark', bookmark: { label: 'made over a bare prototype' } });
    function Legacy() { this.label = 'from a constructor'; }
    Legacy.prototype = Object.create(null);
    expect(await port.call('viz.bookmark', new Legacy())).toMatchObject({ ok: true, verb: 'bookmark', bookmark: { label: 'from a constructor' } });
    // one more prototype between, and it is no plain object
    expect((await port.call('viz.bookmark', Object.create(made))).detail).toBe(
      'viz.bookmark takes its arguments as one plain object and received an object that is not a plain object. The call was refused and nothing was changed.',
    );
    expect(await landed(session)).toEqual({ ...before, bookmarks: before.bookmarks + 2 });
  });

  it('a plain object parsed in another realm is served as on main; a class instance of that realm is refused', async () => {
    const { session, call } = door('agent port, names: api-safe');
    const before = session.bookmarks().length;
    expect(await call('bookmark', runInNewContext('JSON.parse(\'{"label":"from another realm"}\')'))).toMatchObject({ ok: true, bookmark: { label: 'from another realm' } });
    expect(session.bookmarks()).toHaveLength(before + 1);
    expect((await call('bookmark', runInNewContext('new (class Arguments { label = "x"; })()'))).detail).toBe(
      'bookmark takes its arguments as one plain object and received an object that is not a plain object. The call was refused and nothing was changed.',
    );
    expect(session.bookmarks()).toHaveLength(before + 1);
  });

  it('a Proxy that answers honestly is read as the data it shows: its `get` trap never runs', async () => {
    const { session, call } = door('agent port, as agent, selectionActors, compact analysis results');
    let ran = false;
    const proxy = new Proxy({ label: 'through a proxy' }, { get(target, key) { ran = true; return target[key]; } });
    expect(await call('viz.bookmark', proxy)).toMatchObject({ ok: true, bookmark: { label: 'through a proxy' } });
    expect(ran).toBe(false);
    expect(session.bookmarks().map((bookmark) => bookmark.name)).toContain('through a proxy');
  });

  it('says what it received, in the library\'s words', async () => {
    const { call, state } = door('agent port');
    const before = await state();
    const said = async (value) => (await call('viz.whats_here', value)).detail;
    const tail = ' The call was refused and nothing was changed.';
    expect(await said(null)).toBe('viz.whats_here takes its arguments as one plain object and received null.' + tail);
    expect(await said(['of'])).toBe('viz.whats_here takes its arguments as one plain object and received an array.' + tail);
    expect(await said('of')).toBe('viz.whats_here takes its arguments as one plain object and received a string.' + tail);
    expect(await said(7)).toBe('viz.whats_here takes its arguments as one plain object and received a number.' + tail);
    expect(await said(new Map())).toBe('viz.whats_here takes its arguments as one plain object and received an object that is not a plain object.' + tail);
    expect(await said({ get of() { throw new Error('ran'); } })).toBe(
      'viz.whats_here did not read the argument "of": it does not hold a plain value (it is a getter, for example).' + tail + ' Send plain data.',
    );
    expect(await said(new Proxy({}, { ownKeys() { throw new Error('ran'); } }))).toBe(
      'viz.whats_here could not read its arguments: reading them threw an error.' + tail + ' Send plain data.',
    );
    expect((await call('viz.whats_here')).ok).toBe(true);
    expect((await call('viz.whats_here', undefined)).ok).toBe(true);
    expect((await call('viz.whats_here', Object.assign(Object.create(null), { of: ['views'] }))).ok).toBe(true);
    expect(await state()).toBe(before);
  });
});

it('reads the whole state it compares: a landed act does change it', async () => {
  const { session, call } = door('agent port, selectionHistory');
  const before = await sessionState(session);
  expect((await call('viz.dispatch', { verb: 'annotate', target: 'bar', note: 'seen' })).ok).toBe(true);
  expect(await sessionState(session)).not.toBe(before);
});
