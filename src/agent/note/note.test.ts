/**
 * THE `note` TOOL — what lands, what is refused, and the yes it needs to edit another actor's words.
 *
 * The record that lands: one `describe` of `note:<id>`.caption, author `agent` (with the model the host named),
 * a basis of the selections in force and the cursor, the refs from typed links or from spans, a cause.
 *
 * The refusal table (`nothing` = the log, the gaps and the cursor are as they were):
 *
 * | case                                                   | answer                               | recorded          |
 * |--------------------------------------------------------|--------------------------------------|-------------------|
 * | no text, blank text, text that is not text             | PAYLOAD_INVALID                      | nothing           |
 * | an id that is not a note id                            | PAYLOAD_INVALID                      | nothing           |
 * | refs not a list, an entry not an object, a name a ref does not take, a span that is not two whole numbers, a target that is not text, a getter (never run), more than 200 | PAYLOAD_INVALID | nothing |
 * | a typed name that is neither a bookmark nor a saved selection | PAYLOAD_INVALID, the resolver's sentence (with the escape for a bare one) | nothing |
 * | an argument the tool does not list                     | PAYLOAD_INVALID (argument admission) | nothing           |
 * | a ref to a commit the log does not hold (typed, spans) | the session's gap, in the prose door's words | the gap row |
 * | a ref to a commit on another branch                    | the session's gap (`on another branch`) | the gap row    |
 * | a ref to a bookmark / saved selection that does not exist | the session's gap, in the prose door's words | the gap row |
 * | an id that names no note here                          | UNKNOWN_NOTE, with the notes held    | nothing           |
 * | the note was taken off between prepare and land        | UNKNOWN_NOTE                         | nothing           |
 * | an edit of a note another actor wrote                  | NEEDS_APPROVAL, `writtenBy`          | nothing           |
 * | … landed with an approval by another actor             | NEEDS_APPROVAL                       | nothing           |
 * | … landed with an approval by the actor who wrote it    | lands; the commit records the approval | one commit      |
 * | an edit of a note two other actors wrote               | NEEDS_APPROVAL, whatever the approval | nothing          |
 * | a fresh id another call took between prepare and land | POSITION_MOVED                       | nothing           |
 * | an approved land after the session moved               | POSITION_MOVED                       | nothing           |
 * | declined                                               | DECLINED                             | the decline's gap |
 * | `notes` that is not true or { model }, a model that is not a name | TypeError at the port        | —                 |
 */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildDashboard, NOTE_REFS_LIMIT, vizAsTools, vizToolDescriptors } from '../index.js';
import type { VizPrepared, VizToolsOptions } from '../index.js';
import { mcpServer } from '../../mcp/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import type { InteractionSession } from '../../session/index.js';
import { NOTE_DESCRIPTION } from './menu.js';
import { allCalculations } from '../../calculations/index.js';

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
const portOf = (session: InteractionSession, options: VizToolsOptions = { notes: { model: 'model-a' } }) => vizAsTools(session, options);
const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const standing = (s: InteractionSession): string => JSON.stringify({ log: s.log.records, gaps: s.gaps(), cursor: s.cursor() });
const ready = (p: VizPrepared): Extract<VizPrepared, { status: 'ready' }> => {
  if (p.status !== 'ready') throw new Error(`expected a ready call, got ${JSON.stringify(p)}`);
  return p;
};
const user = { requestedBy: 'user', computedBy: 'user' } as const;
const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };

/** A session with one selection (`s1`), a bookmark `b1` ("Start") and a saved selection `p1` ("coastal"). */
async function held(): Promise<InteractionSession> {
  const session = fresh();
  await portOf(session).call('viz.dispatch', FORMAL);
  if (!session.bookmark('Start', 's1', 'user').ok) throw new Error('fixture bookmark');
  if (!session.saveSelection('coastal', { live: 'all' }, 'user').ok) throw new Error('fixture saved selection');
  return session;
}

/** A person's words on a note slot, landed through the session's own door. */
const personWrites = (s: InteractionSession, id: string, slot: 'title' | 'caption', text: string | null, as: 'user' | 'system' = 'user') =>
  s.dispatch({ verb: 'describe', viewId: `note:${id}`, slot, record: text === null ? null : { text, author: { kind: 'human' } }, cause: { requestedBy: as, computedBy: as } }, { as });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('the menu', () => {
  it('a port that does not ask for notes keeps the bytes it had', () => {
    expect(digest(vizToolDescriptors())).toBe('1ecc947637501b369f367fab5139188289c530163e0a9fe3a2da25d6d3136781');
    expect(vizToolDescriptors({ notes: false })).toEqual(vizToolDescriptors());
    expect(vizAsTools(fresh(), { notes: false }).tools()).toEqual(vizToolDescriptors());
  });

  it('`note` comes after every other tool but the gesture tools, and says when to use it', () => {
    const names = vizAsTools(fresh(), { notes: true, chartKinds: true, gestures: ['step'], attention: () => ({}) }).tools().map((t) => t.name);
    expect(names.slice(-3)).toEqual(['viz.chart_kinds', 'viz.note', 'viz.step']);
    expect(vizToolDescriptors({ notes: true })).toEqual([...vizToolDescriptors(), expect.objectContaining({ name: 'viz.note' })]);
    expect(NOTE_DESCRIPTION).toContain('Write a finding down in the dashboard\'s notes, citing the steps it rests on; it changes no chart.');
    expect(vizAsTools(fresh(), { notes: { model: 'model-a' } }).tools()).toEqual(vizToolDescriptors({ notes: true }));
    expect(digest(vizToolDescriptors({ notes: true }))).toMatchInlineSnapshot(`"22a5bb57c0359f29fe056c2450cd07b51e08635a6d34c8abefd2255356965f9a"`);
  });

  it.each([
    ['a text', 'yes', 'notes must be true, or { model }'],
    ['null', null, 'notes must be true, or { model }'],
    ['a list', [], 'notes must be true, or { model }'],
    ['a model that is not text', { model: 7 }, 'notes.model must be the model\'s name, as text'],
    ['a model behind a getter', Object.defineProperty({}, 'model', { get: () => 'm' }), 'notes.model must be the model\'s name, as text'],
    ['an empty model', { model: '' }, 'notes.model is empty'],
    ['a model with a line break', { model: 'a\nb' }, 'notes.model holds the character U+000A'],
  ])('refuses %s as the notes option, with a TypeError', (_what, notes, words) => {
    expect(() => vizAsTools(fresh(), { notes } as never)).toThrow(TypeError);
    expect(() => vizAsTools(fresh(), { notes } as never)).toThrow(words);
  });

  it('`notes: {}` and `notes: true` offer the tool with no model', async () => {
    for (const notes of [true, {}] as const) {
      const session = fresh();
      const answer = await vizAsTools(session, { notes }).call('viz.note', { text: 'Plain words.' });
      expect((answer['commit'] as { value: { author: unknown } }).value.author).toEqual({ kind: 'agent' });
    }
  });
});

describe('what lands: one describe of a note, with the agent as author and a basis', () => {
  it('typed links become refs: a commit by its id, a bookmark and a saved selection by their names', async () => {
    const session = await held();
    const before = session.log.records.length;
    const answer = await portOf(session).call('viz.note', { text: '[Formal dresses](#s1) sell well since @Start, in @[coastal]. \\#1 stays words.', intent: 'note this' }, { toolCallId: 'call-1', runId: 'run-1', correlationId: 'turn-1' });
    expect(answer).toMatchObject({ ok: true, verb: 'describe', note: 'n1' });
    expect(session.log.records).toHaveLength(before + 1);
    const commit = session.log.records.at(-1)!;
    expect(commit).toMatchObject({ viewId: 'prose:note:n1', field: 'caption', cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'note this' }, agentCall: { toolCallId: 'call-1', runId: 'run-1' }, correlationId: 'turn-1' });
    // `actorMeta` is the note lane's label, the same on every note commit: who wrote this one is its cause (above), whose words they are its author
    expect(commit.actorMeta).toEqual({ actor: 'user', label: 'a note' });
    const text = 'Formal dresses sell well since @Start, in @[coastal]. #1 stays words.';
    expect(commit.value).toEqual({
      text,
      author: { kind: 'agent', model: 'model-a' },
      basis: { filters: { bar: { kind: 'point', field: 'category', value: 'Formal' } }, atCommit: 's1' },
      refs: [
        { span: [0, 14], commit: 's1' },
        { span: [text.indexOf('@Start'), text.indexOf('@Start') + 6], bookmark: 'b1', label: 'Start' },
        { span: [text.indexOf('@[coastal]'), text.indexOf('@[coastal]') + 10], saved: 'p1', label: 'coastal' },
      ],
    });
    expect(answer['described']).toMatchObject({ slot: 'caption', status: 'current', text });
  });

  it('refs as spans: the text is stored as sent, and nothing in it is read as a link', async () => {
    const session = await held();
    const text = '[x](#s1) stays as typed; 18 rows.';
    const answer = await portOf(session).call('viz.note', { text, refs: [{ span: [26, 33], commit: 's1' }, { span: [0, 8], bookmark: 'b1' }, { span: [0, 8], saved: 'p1' }] });
    expect(answer).toMatchObject({ ok: true });
    expect(session.log.records.at(-1)!.value).toMatchObject({ text, refs: [{ span: [26, 33], commit: 's1' }, { span: [0, 8], bookmark: 'b1' }, { span: [0, 8], saved: 'p1' }] });
  });

  it('words with no link land with no refs; the basis states the selections in force, {} for none', async () => {
    const session = fresh();
    await portOf(session).call('viz.note', { text: 'Nothing selected yet.' });
    expect(session.log.records.at(-1)!.value).toEqual({ text: 'Nothing selected yet.', author: { kind: 'agent', model: 'model-a' }, basis: { filters: {}, atCommit: null } });
  });

  it('a port served to a person writes a person\'s note; one served to the system writes as an agent', async () => {
    const [person, system] = [fresh(), fresh()];
    await vizAsTools(person, { as: 'user', notes: { model: 'model-a' } }).call('viz.note', { text: 'Mine.' });
    await vizAsTools(system, { as: 'system', notes: { model: 'model-a' } }).call('viz.note', { text: 'Its.' });
    expect(person.log.records.at(-1)).toMatchObject({ cause: { requestedBy: 'user' }, value: { author: { kind: 'human' } } });
    expect((person.log.records.at(-1)!.value as { author: unknown }).author).toEqual({ kind: 'human' });
    expect(system.log.records.at(-1)).toMatchObject({ cause: { requestedBy: 'system' }, value: { author: { kind: 'agent', model: 'model-a' } } });
  });

  it('the note reads stale when the selections move, as a caption does', async () => {
    const session = await held();
    const port = portOf(session);
    await port.call('viz.note', { text: 'Formal only.' });
    await port.call('viz.dispatch', { ...FORMAL, value: 'Party' });
    const notes = (await port.call('viz.whats_here', { of: ['notes'] }))['notes'] as { prose: { status: string; changed: string[] }[] }[];
    expect(notes[0]!.prose[0]).toMatchObject({ status: 'stale', changed: ['filters'] });
  });

  it('a fresh id is the first n<k> no commit has named, so a note taken off keeps its id', async () => {
    const session = fresh();
    const port = portOf(session);
    expect(await port.call('viz.note', { text: 'One.' })).toMatchObject({ note: 'n1' });
    await personWrites(session, 'n1', 'caption', null, 'user');
    await personWrites(session, 'n2', 'caption', 'A person\'s.');
    expect(await port.call('viz.note', { text: 'Three.' })).toMatchObject({ ok: true, note: 'n3' });
  });

  it('an edit of the agent\'s own note replaces its words; its title stays', async () => {
    const session = fresh();
    const port = portOf(session);
    await port.call('viz.note', { text: 'First words.' });
    await session.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'title', record: { text: 'Heading', author: { kind: 'agent' }, basis: {} }, cause: { requestedBy: 'agent', computedBy: 'agent' } }, { as: 'agent' });
    expect(await port.call('viz.note', { id: 'n1', text: 'Second words.' })).toMatchObject({ ok: true, note: 'n1' });
    const [note] = (await port.call('viz.whats_here', { of: ['notes'] }))['notes'] as { id: string; prose: { slot: string; text: string }[] }[];
    expect(note!.prose.map((p) => [p.slot, p.text])).toEqual([['title', 'Heading'], ['caption', 'Second words.']]);
  });
});

describe('refusals', () => {
  const unchanged = async (args: unknown, reason: string, detail: string | RegExp): Promise<void> => {
    const session = await held();
    const before = standing(session);
    const answer = await portOf(session).call('viz.note', args);
    expect(answer).toMatchObject({ ok: false, reason });
    expect(answer['detail']).toMatch(detail);
    expect(standing(session)).toBe(before);
  };

  it.each([
    ['no text', {}, 'note requires its words as text, with something in it'],
    ['blank text', { text: '  \n' }, 'note requires its words as text, with something in it'],
    ['text that is not text', { text: 7 }, 'note requires its words as text, with something in it'],
    ['an id that is not a note id', { text: 'x', id: 'a b' }, 'id must be the id of a note'],
    ['an id that is not text', { text: 'x', id: 7 }, 'id must be the id of a note'],
    ['refs that are not a list', { text: 'x', refs: { span: [0, 1] } }, 'refs must be a list'],
    ['a ref that is not an object', { text: 'x', refs: ['s1'] }, 'refs[0] must be an object'],
    ['a ref with a name it does not take', { text: 'x', refs: [{ span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 1 } }] }, 'refs[0] names "claim" — a ref takes span and one of commit, bookmark, saved'],
    ['a span that is not two whole numbers', { text: 'x', refs: [{ span: [0], commit: 's1' }] }, 'refs[0].span must be [start, end], two whole numbers'],
    ['a span of halves', { text: 'x', refs: [{ span: [0, 0.5], commit: 's1' }] }, 'refs[0].span must be [start, end], two whole numbers'],
    ['a target that is not text', { text: 'x', refs: [{ span: [0, 1], bookmark: 1 }] }, 'refs[0].bookmark must be an id, as text'],
    ['too many refs', { text: 'x', refs: Array.from({ length: NOTE_REFS_LIMIT + 1 }, () => ({ span: [0, 1], commit: 's1' })) }, `refs lists ${String(NOTE_REFS_LIMIT + 1)} refs — a note takes at most ${String(NOTE_REFS_LIMIT)}`],
    ['too many typed links', { text: '#s1 '.repeat(NOTE_REFS_LIMIT + 1) }, `the words link ${String(NOTE_REFS_LIMIT + 1)} times`],
    ['a typed link to a name that is neither', { text: '[the coast](@[nowhere])' }, '@nowhere is neither a saved selection nor a bookmark'],
    ['a bare mention of a name that is neither', { text: 'see @nowhere' }, '@nowhere is neither a saved selection nor a bookmark — to keep it as plain words, write \\@nowhere'],
    ['an argument the tool does not list', { text: 'x', record: {} }, 'does not take the argument "record"'],
  ])('%s: PAYLOAD_INVALID, and nothing is recorded', async (_what, args, detail) => {
    await unchanged(args, 'PAYLOAD_INVALID', detail);
  });

  it('a getter in a ref is refused and never run', async () => {
    let ran = 0;
    const ref = { span: [0, 1] };
    Object.defineProperty(ref, 'commit', { get: () => { ran++; return 's1'; }, enumerable: true });
    await unchanged({ text: 'x', refs: [ref] }, 'PAYLOAD_INVALID', 'refs[0].commit must be an id, as text');
    const span = [0];
    Object.defineProperty(span, 1, { get: () => { ran++; return 1; }, enumerable: true });
    await unchanged({ text: 'x', refs: [{ span, commit: 's1' }] }, 'PAYLOAD_INVALID', 'refs[0].span must be [start, end], two whole numbers');
    expect(ran).toBe(0);
  });

  it('an id that names no note here: UNKNOWN_NOTE, with the notes held', async () => {
    await unchanged({ text: 'x', id: 'n9' }, 'UNKNOWN_NOTE', 'no note "n9" at this position — there are no notes; omit id to write a new one');
    const session = fresh();
    await portOf(session).call('viz.note', { text: 'One.' });
    expect(await portOf(session).call('viz.note', { text: 'x', id: 'n9' })).toEqual({ ok: false, reason: 'UNKNOWN_NOTE', notes: ['n1'], detail: 'no note "n9" at this position — the notes are "n1"; omit id to write a new one' });
  });

  /** A refusal of the session's prose door: one gap row, in the door's words, and no commit. */
  const doorRefuses = async (session: InteractionSession, args: unknown, detail: string): Promise<void> => {
    const [commits, gaps] = [session.log.records.length, session.gaps().length];
    const answer = await portOf(session).call('viz.note', args);
    expect(answer).toMatchObject({ ok: false, verb: 'describe', gap: { code: 'guard-failed', op: 'describe', detail }, note: 'n1' });
    expect(session.log.records).toHaveLength(commits);
    expect(session.gaps()).toHaveLength(gaps + 1);
  };

  it.each([
    ['a typed link', { text: '[gone](#s99) fell.' }],
    ['a bare mention', { text: 'see #s99' }],
    ['a span', { text: 'gone fell.', refs: [{ span: [0, 4], commit: 's99' }] }],
  ])('a commit the log does not hold, as %s: the prose door refuses it in its own words', async (_what, args) => {
    await doorRefuses(await held(), args, '"note:n1".caption.refs[0] points at a commit the log does not hold: "s99"');
  });

  it('a commit on another branch: refused, saying so', async () => {
    const session = await held();
    await portOf(session).call('viz.dispatch', { ...FORMAL, value: 'Party' });
    session.seek('s1');
    await portOf(session).call('viz.dispatch', { ...FORMAL, value: 'Work' });
    await doorRefuses(session, { text: '[then](#s2) moved.' }, '"note:n1".caption.refs[0] cites commit "s2", which is on another branch — these words stand at a moment that never saw it; seek to it (or bring it over) and write them there');
  });

  it.each([
    ['a bookmark', { bookmark: 'b9' }, '"note:n1".caption.refs[0] points at a bookmark that does not exist: "b9" — the bookmarks are "Start"'],
    ['a saved selection', { saved: 'p9' }, '"note:n1".caption.refs[0] points at a saved selection that does not exist: "p9" — the pictures are "coastal"'],
  ])('%s that does not exist: the prose door refuses it in its own words', async (_what, target, detail) => {
    await doorRefuses(await held(), { text: 'there', refs: [{ span: [0, 5], ...target }] }, detail);
  });
});

describe('an edit of a note another actor wrote needs that actor\'s yes', () => {
  it('without it nothing is written: NEEDS_APPROVAL names who wrote it', async () => {
    const session = fresh();
    await personWrites(session, 'n1', 'caption', 'A person\'s words.');
    const before = standing(session);
    expect(await portOf(session).call('viz.note', { id: 'n1', text: 'Mine now.' })).toEqual({
      ok: false, reason: 'NEEDS_APPROVAL', note: 'n1', writtenBy: 'user',
      detail: 'the words of note "n1" are words "user" wrote, so nothing was written — it needs that actor\'s yes: the host lands this call with an approval by "user"',
    });
    expect(standing(session)).toBe(before);
  });

  it('a title another actor wrote is not the words the tool replaces: the agent writes its own words again with no yes, and the title stays', async () => {
    const session = fresh();
    await portOf(session).call('viz.note', { text: 'The agent\'s body.' });
    await personWrites(session, 'n1', 'title', 'A person\'s title');
    const titleCommit = session.log.records.at(-1);
    expect(await portOf(session).call('viz.note', { id: 'n1', text: 'The agent\'s body, again.' })).toMatchObject({ ok: true, note: 'n1' });
    const [note] = (await session.overview()).notes;
    expect(note!.prose.map((p) => [p.slot, p.text])).toEqual([['title', 'A person\'s title'], ['caption', 'The agent\'s body, again.']]);
    expect(session.log.records.filter((c) => c.field === 'title')).toEqual([titleCommit]);
  });

  it('a note whose words were taken off, under a person\'s title: the agent writes words with no yes', async () => {
    const session = fresh();
    await personWrites(session, 'n1', 'caption', 'A person\'s body.');
    await personWrites(session, 'n1', 'title', 'A person\'s title');
    await personWrites(session, 'n1', 'caption', null);
    expect(await portOf(session).call('viz.note', { id: 'n1', text: 'New words.' })).toMatchObject({ ok: true, note: 'n1' });
  });

  it('an approval by another actor is not that actor\'s yes; an approval by the writer lands, recorded on the commit', async () => {
    const session = fresh();
    await personWrites(session, 'n1', 'caption', 'A person\'s words.');
    const port = portOf(session);
    const before = standing(session);
    expect(await ready(await port.prepare('viz.note', { id: 'n1', text: 'Mine now.' })).land({ approval: { by: 'system' } })).toMatchObject({ ok: false, reason: 'NEEDS_APPROVAL' });
    expect(standing(session)).toBe(before);
    const answer = await ready(await port.prepare('viz.note', { id: 'n1', text: 'Mine now.' })).land({ approval: { by: 'user', approver: 'reviewer-7' } });
    expect(answer).toMatchObject({ ok: true, note: 'n1', commit: { approval: { by: 'user' } } });
    expect(JSON.stringify(answer)).not.toContain('reviewer-7');
    expect(session.log.records.at(-1)).toMatchObject({ viewId: 'prose:note:n1', cause: { requestedBy: 'agent' }, approval: { by: 'user', approver: 'reviewer-7' } });
    // the words are the agent's now: its next edit needs no yes
    expect(await port.call('viz.note', { id: 'n1', text: 'Mine again.' })).toMatchObject({ ok: true });
  });

  it('the yes asked for is the writer\'s of the words replaced, not of the title', async () => {
    const session = fresh();
    await personWrites(session, 'n1', 'caption', 'A person\'s body.');
    await personWrites(session, 'n1', 'title', 'The system\'s title', 'system');
    const prepared = ready(await portOf(session).prepare('viz.note', { id: 'n1', text: 'x' }));
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: true, note: 'n1' });
    const [note] = (await session.overview()).notes;
    expect(note!.prose.map((p) => [p.slot, p.text])).toEqual([['title', 'The system\'s title'], ['caption', 'x']]);
  });

  it('a held call can be declined: the no is recorded, and nothing is written', async () => {
    const session = fresh();
    await personWrites(session, 'n1', 'caption', 'A person\'s words.');
    const prepared = ready(await portOf(session).prepare('viz.note', { id: 'n1', text: 'Mine now.' }));
    expect(prepared.approvable).toBe(true);
    const commits = session.log.records.length;
    expect(prepared.decline!({ by: 'user', reason: 'keep mine' })).toMatchObject({ ok: false, reason: 'DECLINED', declined: { by: 'user', reason: 'keep mine' } });
    expect(session.log.records).toHaveLength(commits);
    expect(session.gaps().at(-1)).toMatchObject({ code: 'declined', op: 'describe', target: 'note:n1' });
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ reason: 'DECLINED' });
  });
});

describe('prepare, then land', () => {
  it('prepare lands nothing, and hands the one act that lands', async () => {
    const session = await held();
    const before = standing(session);
    const args = { text: '[Formal](#s1) sells.' };
    const prepared = ready(await portOf(session).prepare('viz.note', args));
    expect(standing(session)).toBe(before);
    expect(prepared.tool).toBe('note');
    args.text = 'changed after prepare';
    const answer = await prepared.land();
    expect(answer).toMatchObject({ ok: true });
    expect(session.log.records.at(-1)!.value).toEqual(prepared.act!.verb === 'describe' && 'record' in prepared.act! ? prepared.act.record : undefined);
    expect(Object.isFrozen(prepared.act)).toBe(true);
  });

  it('a note taken off between prepare and land: UNKNOWN_NOTE, nothing written', async () => {
    const session = fresh();
    const port = portOf(session);
    await port.call('viz.note', { text: 'One.' });
    await port.call('viz.note', { text: 'Other.' });
    const prepared = ready(await port.prepare('viz.note', { id: 'n1', text: 'Two.' }));
    await personWrites(session, 'n1', 'caption', null, 'agent' as never);
    const before = standing(session);
    expect(await prepared.land()).toEqual({ ok: false, reason: 'UNKNOWN_NOTE', notes: ['n2'], detail: 'no note "n1" at this position any more, so nothing was written — the notes are "n2"; omit id to write a new one' });
    expect(standing(session)).toBe(before);
  });

  it('the session moved to before the note was written: UNKNOWN_NOTE at the land', async () => {
    const session = await held();
    const port = portOf(session);
    await port.call('viz.note', { text: 'One.' });
    const prepared = ready(await port.prepare('viz.note', { id: 'n1', text: 'Two.' }));
    session.seek('s1');
    expect(await prepared.land()).toMatchObject({ ok: false, reason: 'UNKNOWN_NOTE', notes: [] });
  });

  it('a fresh id another call took between prepare and land: POSITION_MOVED, nothing written', async () => {
    const session = fresh();
    const port = portOf(session);
    const [first, second] = [ready(await port.prepare('viz.note', { text: 'One.' })), ready(await port.prepare('viz.note', { text: 'Two.' }))];
    expect(await first.land()).toMatchObject({ ok: true, note: 'n1' });
    const before = standing(session);
    expect(await second.land()).toEqual({
      ok: false, reason: 'POSITION_MOVED', note: 'n1', left: 1,
      detail: 'the note id "n1" was written by another call since this one was prepared (it was prepared at o-root, the session stands at o-s1), so nothing was done — prepare the call again',
    });
    expect(standing(session)).toBe(before);
  });

  it('an approved land after the session moved: POSITION_MOVED, as for every held act, and the session keeps its own stale-offer row', async () => {
    const session = await held();
    const prepared = ready(await portOf(session).prepare('viz.note', { text: 'Formal only.' }));
    await session.dispatch({ ...FORMAL, value: 'Party', cause: user } as never, { as: 'user' });
    const commits = session.log.records.length;
    expect(await prepared.land({ approval: { by: 'user' } })).toMatchObject({ ok: false, reason: 'POSITION_MOVED', note: 'n1' });
    expect(session.log.records).toHaveLength(commits);
    expect(session.gaps().at(-1)).toMatchObject({ code: 'stale-offer', op: 'describe', target: 'note:n1' });
  });

  it('the cursor is left out of the basis when the session moved while the overview was read', async () => {
    const session = await held();
    const overview = session.overview.bind(session);
    vi.spyOn(session, 'overview').mockImplementation(async (options) => {
      const read = await overview(options);
      session.seek('s1');
      await session.dispatch({ ...FORMAL, value: 'Party', cause: user } as never, { as: 'user' });
      return read;
    });
    const prepared = ready(await portOf(session).prepare('viz.note', { text: 'x' }));
    expect(prepared.act).toMatchObject({ record: { basis: { filters: { bar: { value: 'Formal' } } } } });
    expect((prepared.act as { record: { basis: object } }).record.basis).not.toHaveProperty('atCommit');
  });
});

describe('an MCP server serves it like the others', () => {
  it('lists `viz.note` when the host asks for notes, and a call writes the note', async () => {
    const session = await held();
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await mcpServer(session, { notes: { model: 'model-a' } }).connect(serverSide);
    const client = new Client({ name: 'note-test', version: '0.0.0' });
    await client.connect(clientSide);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(vizAsTools(fresh(), { notes: true }).tools().map((t) => t.name));
    const answer = JSON.parse(((await client.callTool({ name: 'viz.note', arguments: { text: '[Formal](#s1) sells.' } })).content as { text: string }[])[0]!.text) as Record<string, unknown>;
    expect(answer).toMatchObject({ ok: true, note: 'n1' });
    expect(session.log.records.at(-1)).toMatchObject({ viewId: 'prose:note:n1', value: { author: { kind: 'agent', model: 'model-a' } } });
    await client.close();
  });
});
