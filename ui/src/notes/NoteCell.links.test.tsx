// @vitest-environment jsdom
/**
 * A PERSON LINKS THEIR OWN WORDS, AND ASKS THE RECORD TO CHECK A NUMBER — in
 * the real note cell. The rules are the prose door's (`src/prose/link.ts`,
 * `linkClaim.ts`; their case table is in `src/prose/link.test.ts`); this file
 * holds what the cell does with them.
 *
 * | case                                            | the cell                                                            |
 * |-------------------------------------------------|---------------------------------------------------------------------|
 * | `[3 orders](#s1)`, check on, Save               | one describe: text "3 orders", one ref with claim rows 3            |
 * | `[3 of 4](#s1)`                                 | no checkbox; "holds more than one number, so no single one …"       |
 * | `[3 starts](@[Start])`, bare `#s1`, `[three](#s1)` | no checkbox, nothing said                                        |
 * | an agent's link with a claim, opened            | `[3 orders](#s1)`, checkbox on; Save unchanged sends the same ref   |
 * | words edited to 4 / to "4 of 5" / check off     | claim 4 / no claim (the reason shows) / no claim                    |
 * | "3 orders" (claim 3) edited to "3 of 4 orders"  | no box, "holds more than one number"; no claim sent (as typed fresh)|
 * | `ranked #1 in sales`, no refs (B1)              | opens `ranked \#1 in sales`; Save unchanged sends the same words    |
 * | a fresh `#1` typed                              | Save refused with the sentence and the escape as advice            |
 * | `see #s1`, no refs: a word that names something | opens `see \#s1`; Save sends the words with no ref                  |
 * | a stored check on a bookmark ref (B3)           | a line before any save; Save sends the ref without it               |
 * | a stored check of 3 on "5 orders" (B3)          | box for 5, OFF, a line; Save sends no claim; ticking sends 5        |
 * | a stored check the build cannot read            | a line before any save                                              |
 * | links to a bookmark and a commit not held (S2)  | opens as plain words, one line per link; Save sends the words without them, nothing sent before |
 * | a bookmark renamed `a]b`, which no link can type | the same: plain words, a line naming the bookmark                  |
 * | an agent's overlapping refs                     | Edit opens nothing; the writer's sentence is shown                  |
 * | stored literal `[a](#s1)` + ref on `#s1`        | opens as `\[a](#s1)`; Save sends the same text and ref              |
 * | `[w](#zz)`                                      | Save refused with the resolver's sentence; no describe              |
 * | REAL two-table session, tables known (B4)       | no box, one line; Save lands with no claim                          |
 * | REAL two-table session, tables not known        | the box; Save refused with the door's own sentence, draft kept      |
 * | a link added before a checked one               | the check stays on its own link                                     |
 * | REAL PATH: buildDashboard → session → the cell  | the claim lands through describe with the person as the cause, and  |
 * |   (typed rows, untyped inline rows)             | the phrase "3" reads the served status                              |
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor, screen, act } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import type { DashboardDef } from 'vizfootprint/def';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { createSessionView, mapPollState, sessionSource } from '../adapter/sessionView.js';
import type { RawPollState } from '../adapter/sessionView.js';
import type { NoteView, ProseRefView } from '../adapter/types.js';
import { NoteCell, linkablesOf, mentionWorldOf } from './index.js';

afterEach(cleanup);

const RAW: RawPollState = {
  defaultTable: 'data',
  records: [{ id: 's1', parent: null, viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'user', intent: 'pick formal' } }],
  activeSelections: [],
  bookmarks: [{ id: 'b1', label: 'Start', commitId: 's1', at: 's1', ts: 1, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }],
  head: 's1',
  cursor: 's1',
  saved: [],
};
const state = mapPollState(RAW);
const world = mentionWorldOf(state);
const linkables = linkablesOf(state);
const LABEL = 'category = Formal — pick formal';

const noteOf = (text: string, refs: readonly ProseRefView[], kind: 'human' | 'agent' = 'agent'): NoteView => ({ id: 'n1', prose: [{ slot: 'caption', text, status: 'current', changed: [], author: kind === 'agent' ? { kind, model: 'm' } : { kind }, levels: [], refs }], proposals: [] });
const landed = () => vi.fn(async (_id: string, _slot: 'title' | 'caption', _record: Readonly<Record<string, unknown>> | null) => ({ ok: true as const }));

/** Mount, open the editor and type; answers the textarea and the describe spy. */
function editing(note: NoteView | undefined, onDescribe = landed()) {
  const view = render(<NoteCell note={note ?? { id: 'n1', prose: [], proposals: [] }} fresh={note === undefined} world={world} linkables={linkables} by="you" onDescribe={onDescribe} />);
  if (note !== undefined) fireEvent.click(screen.getByRole('button', { name: 'edit note n1' }));
  const area = view.container.querySelector('textarea') as HTMLTextAreaElement | null;
  const type = (value: string) => fireEvent.change(area!, { target: { value } });
  const save = () => fireEvent.submit(view.container.querySelector('form')!);
  return { ...view, area, type, save, onDescribe };
}
const sent = (onDescribe: ReturnType<typeof landed>) => onDescribe.mock.calls[0]![2] as { text: string; refs?: readonly unknown[] };

describe('the note cell: typed links and "check this number"', () => {
  it('a link to a commit with one number offers a labelled checkbox; on, the save carries the claim', async () => {
    const { type, save, onDescribe, container } = editing(undefined);
    type('[3 orders](#s1) came from the South');
    const box = screen.getByRole('checkbox', { name: 'check this number: 3 in “3 orders”' });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(container.querySelector('legend')!.textContent).toBe('Ask the record to check a number');
    fireEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(true);
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toEqual({ text: '3 orders came from the South', author: { kind: 'human', by: 'you' }, refs: [{ span: [0, 8], commit: 's1', label: LABEL, claim: { measure: 'rows', value: 3 } }] });
  });

  it('two numbers: no checkbox, a short reason; a bookmark, a bare mention or words with no digit: nothing at all', () => {
    const { type, container } = editing(undefined);
    type('[3 of 4](#s1)');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(container.querySelector('.vzf-note-checks')!.textContent).toContain('“3 of 4” holds more than one number, so no single one can be checked');
    type('[3 starts](@[Start]) and #s1 and [three](#s1)');
    expect(container.querySelector('.vzf-note-checks')).toBeNull();
  });

  it('an agent\'s link with a claim opens in the notation, checked; saved unchanged it sends the same ref, label and claim', async () => {
    const ref = { span: [0, 8] as const, commit: 's1', label: 'big orders', claim: { measure: 'rows' as const, value: 3, table: 'orders' } };
    const { area, save, onDescribe, container } = editing(noteOf('3 orders came', [ref]));
    expect(area!.value).toBe('[3 orders](#s1) came');
    expect((screen.getByRole('checkbox', { name: 'check this number: 3 in “3 orders” on table “orders”' }) as HTMLInputElement).checked).toBe(true);
    expect(container.querySelector('.vzf-note-checks')!.textContent).not.toContain('kept'); // nothing to name: the save keeps it
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe).refs).toEqual([ref]);
  });

  it('claims follow the words: 3 → 4 claims 4; "4 of 5" drops it with the reason; the check off removes it', async () => {
    const ref = { span: [0, 8] as const, commit: 's1', claim: { measure: 'rows' as const, value: 3 } };
    const one = editing(noteOf('3 orders', [ref]));
    one.type('[4 orders](#s1)');
    expect((screen.getByRole('checkbox', { name: 'check this number: 4 in “4 orders”' }) as HTMLInputElement).checked).toBe(true);
    one.save();
    await waitFor(() => expect(one.onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(one.onDescribe).refs).toEqual([{ span: [0, 8], commit: 's1', label: LABEL, claim: { measure: 'rows', value: 4 } }]);
    cleanup();

    const two = editing(noteOf('3 orders', [ref]));
    two.type('[4 of 5](#s1)');
    expect(screen.queryByRole('checkbox')).toBeNull();
    two.save();
    await waitFor(() => expect(two.onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(two.onDescribe).refs).toEqual([{ span: [0, 6], commit: 's1', label: LABEL }]);
    cleanup();

    const three = editing(noteOf('3 orders', [ref]));
    fireEvent.click(screen.getByRole('checkbox', { name: 'check this number: 3 in “3 orders”' }));
    three.save();
    await waitFor(() => expect(three.onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(three.onDescribe).refs).toEqual([{ span: [0, 8], commit: 's1' }]);
  });

  it('edited words follow the rule fresh words follow: "3 orders" (claim 3) edited to "3 of 4 orders" ticks no box and sends no claim', async () => {
    const ref = { span: [0, 8] as const, commit: 's1', claim: { measure: 'rows' as const, value: 3 } };
    const { type, save, onDescribe, container } = editing(noteOf('3 orders', [ref]));
    type('[3 of 4 orders](#s1)');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(container.querySelector('.vzf-note-checks')!.textContent).toBe('Ask the record to check a number“3 of 4 orders” holds more than one number, so no single one can be checked');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe).refs).toEqual([{ span: [0, 13], commit: 's1', label: LABEL }]);
  });

  it('B1 · a note with a mention-shaped word that names nothing opens escaped, and saved unchanged it sends the same words', async () => {
    const { area, save, onDescribe } = editing(noteOf('ranked #1 in sales', [], 'human'));
    expect(area!.value).toBe('ranked \\#1 in sales');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toEqual({ text: 'ranked #1 in sales', author: { kind: 'human', by: 'you' } });
    cleanup();
    const team = editing(noteOf('ask @team about it', [], 'human'));
    expect(team.area!.value).toBe('ask \\@team about it');
  });

  it('B1 · a fresh #1 typed is refused with the escape as advice, and the escape saves it plain', async () => {
    const { type, save, onDescribe } = editing(undefined);
    type('ranked #1 in sales');
    save();
    expect(onDescribe).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('#1 names no commit the log holds — to keep it as plain words, type \\#1');
    type('ranked \\#1 in sales');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toEqual({ text: 'ranked #1 in sales', author: { kind: 'human', by: 'you' } });
  });

  it('B1 · an unlinked word that names something opens escaped, so the save keeps it plain words', async () => {
    const { area, save, onDescribe } = editing(noteOf('see #s1 and @Start', [], 'human'));
    expect(area!.value).toBe('see \\#s1 and \\@Start');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toEqual({ text: 'see #s1 and @Start', author: { kind: 'human', by: 'you' } });
  });

  it('B3 · a stored check the door refuses (on a bookmark) is named before any save; the save sends the ref without it', async () => {
    const ref = { span: [0, 8] as const, bookmark: 'b1', label: 'Start', claim: { measure: 'rows' as const, value: 3 } };
    const { area, save, onDescribe, container } = editing(noteOf('3 starts', [ref]));
    expect(area!.value).toBe('[3 starts](@[Start])');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(container.querySelector('.vzf-note-checks li')!.textContent).toBe('“3 starts”: the check of 3 it carried cannot be kept: a number is checked only on a link to a commit, and this one links a bookmark; saving keeps the link without it');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe).refs).toEqual([{ span: [0, 8], bookmark: 'b1', label: 'Start' }]);
  });

  it('B3 · a stored check of 3 on "5 orders" opens OFF with a line; nothing is rewritten by itself, and ticking is the person\'s act', async () => {
    const ref = { span: [0, 8] as const, commit: 's1', claim: { measure: 'rows' as const, value: 3 } };
    const untouched = editing(noteOf('5 orders', [ref]));
    const box = screen.getByRole('checkbox', { name: 'check this number: 5 in “5 orders”' }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(untouched.container.querySelector('.vzf-note-checks li')!.textContent).toBe('“5 orders”: the stored check (3) does not match the words, so saving drops it');
    untouched.save();
    await waitFor(() => expect(untouched.onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(untouched.onDescribe).refs).toEqual([{ span: [0, 8], commit: 's1' }]);
    cleanup();
    const ticked = editing(noteOf('5 orders', [ref]));
    fireEvent.click(screen.getByRole('checkbox', { name: 'check this number: 5 in “5 orders”' }));
    ticked.save();
    await waitFor(() => expect(ticked.onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(ticked.onDescribe).refs).toEqual([{ span: [0, 8], commit: 's1', claim: { measure: 'rows', value: 5 } }]);
  });

  it('B3 · a stored check this build cannot read (served claim-not-read, no claim) is named before any save', () => {
    const ref = { span: [0, 8] as const, commit: 's1', check: { status: 'not-checked' as const, reason: 'claim-not-read' as const } };
    const { container } = editing(noteOf('3 orders', [ref]));
    expect(container.querySelector('.vzf-note-checks li')!.textContent).toBe('“3 orders”: the check it carried cannot be read by this build; saving keeps the link without it');
  });

  it('S2 · links whose target no typed name reaches open as plain words, each named by a line; nothing is sent until Save, which keeps the words without them', async () => {
    const gone = { span: [4, 9] as const, bookmark: 'b9', label: 'Gone' };
    const lost = { span: [14, 22] as const, commit: 's9', claim: { measure: 'rows' as const, value: 3 } };
    const kept = { span: [27, 30] as const, commit: 's1' };
    const { area, save, onDescribe, container } = editing(noteOf('see @Gone and 3 orders and #s1', [kept, gone, lost]));
    expect(area!.value).toBe('see \\@Gone and 3 orders and #s1');
    expect([...container.querySelectorAll('.vzf-note-checks li')].map((li) => li.textContent)).toEqual([
      '“@Gone”: the link it carried to bookmark “b9” cannot be kept: no name a link can type reaches it here; saving keeps the words without it',
      '“3 orders”: the link it carried to commit “s9” cannot be kept: no name a link can type reaches it here; saving keeps the words without it',
    ]);
    expect(screen.queryByRole('checkbox')).toBeNull(); // its words are plain now: no link, no box
    expect(onDescribe).not.toHaveBeenCalled(); // nothing is rewritten by opening
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toMatchObject({ text: 'see @Gone and 3 orders and #s1', refs: [kept] });
  });

  it('S2 · a bookmark renamed to a name no link can type (a]b) opens as plain words with its line; Cancel sends nothing', () => {
    const renamed = mapPollState({ ...RAW, bookmarks: [{ ...RAW.bookmarks![0]!, label: 'a]b' }] });
    const onDescribe = landed();
    const { container } = render(<NoteCell note={noteOf('start here', [{ span: [0, 5], bookmark: 'b1' }])} world={mentionWorldOf(renamed)} linkables={linkablesOf(renamed)} onDescribe={onDescribe} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit note n1' }));
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe('start here');
    expect(container.querySelector('.vzf-note-checks li')!.textContent).toBe('“start”: the link it carried to bookmark “b1” cannot be kept: no name a link can type reaches it here; saving keeps the words without it');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDescribe).not.toHaveBeenCalled();
  });

  it('a link added before a checked one leaves the check on its own link', async () => {
    const { type, save, onDescribe } = editing(undefined);
    type('[3](#s1)');
    fireEvent.click(screen.getByRole('checkbox', { name: 'check this number: 3 in “3”' }));
    type('[7 days](#s1) then [3](#s1)');
    expect((screen.getByRole('checkbox', { name: 'check this number: 7 in “7 days”' }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: 'check this number: 3 in “3”' }) as HTMLInputElement).checked).toBe(true);
    const days = screen.getByRole('checkbox', { name: 'check this number: 7 in “7 days”' });
    fireEvent.click(days); // each box is its own: turning one on and off leaves the other as it was
    fireEvent.click(days);
    expect((screen.getByRole('checkbox', { name: 'check this number: 3 in “3”' }) as HTMLInputElement).checked).toBe(true);
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe).refs).toEqual([{ span: [0, 6], commit: 's1', label: LABEL }, { span: [12, 13], commit: 's1', label: LABEL, claim: { measure: 'rows', value: 3 } }]);
  });

  it('a note with a title and no words opens with an empty draft; words with no refs open as they read', () => {
    const { container } = render(<NoteCell note={{ id: 'n1', prose: [{ slot: 'title', text: 'Just a title', status: 'current', changed: [], author: { kind: 'human' }, levels: [] }], proposals: [] }} world={world} linkables={linkables} onDescribe={landed()} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit note n1' }));
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
    cleanup();
    const plain = render(<NoteCell note={{ id: 'n1', prose: [{ slot: 'caption', text: 'no links [here]', status: 'current', changed: [], author: { kind: 'human' }, levels: [] }], proposals: [] }} world={world} linkables={linkables} onDescribe={landed()} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit note n1' }));
    expect((plain.container.querySelector('textarea') as HTMLTextAreaElement).value).toBe('no links \\[here]'); // words with no refs: a literal bracket is escaped
  });

  it('an agent\'s overlapping refs: Edit opens nothing and says why; the note reads as before', () => {
    const { container } = render(<NoteCell note={noteOf('big orders', [{ span: [0, 10], commit: 's1' }, { span: [4, 10], commit: 's1' }])} world={world} linkables={linkables} onDescribe={landed()} />);
    fireEvent.click(screen.getByRole('button', { name: 'edit note n1' }));
    expect(container.querySelector('form')).toBeNull();
    expect(screen.getByRole('alert').textContent).toBe('this note cannot open as typed words: the links on "big orders" and "orders" overlap, and a typed link cannot sit inside another; it stays as it is (Remove takes it off the dashboard, if it should be written again)');
    expect(container.querySelector('.vzf-note-body')!.textContent).toContain('big orders');
  });

  it('a stored literal [a](#s1) with a ref on the mention opens escaped and saves the same text and ref: nothing becomes a link by itself', async () => {
    const ref = { span: [4, 7] as const, commit: 's1', label: LABEL };
    const { area, save, onDescribe } = editing(noteOf('[a](#s1)', [ref], 'human'));
    expect(area!.value).toBe('\\[a](#s1)');
    save();
    await waitFor(() => expect(onDescribe).toHaveBeenCalledTimes(1));
    expect(sent(onDescribe)).toMatchObject({ text: '[a](#s1)', refs: [ref] });
  });

  it('a target that names nothing is refused with the resolver\'s sentence', () => {
    const first = editing(undefined);
    first.type('[w](#zz)');
    first.save();
    expect(first.onDescribe).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('#zz names no commit the log holds');
  });
});

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'pick' } as const;
/** Six untyped rows written inline: three in the South. */
const INLINE: DashboardDef = {
  meta: { title: 'orders' },
  data: { orders: { rows: [{ region: 'South', units: 1 }, { region: 'South', units: 4 }, { region: 'North', units: 2 }, { region: 'South', units: 9 }, { region: 'East', units: 3 }, { region: 'North', units: 5 }] } },
  actors: { regions: { actor: 'user', label: 'Regions' } },
  encodings: [{ viewId: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'region' } }],
} as unknown as DashboardDef;

/** The same rows, and a second table: a check must name one of two. */
const TWO_TABLES: DashboardDef = { ...INLINE, data: { ...(INLINE as unknown as { data: object }).data, stores: { rows: [{ store: 'a' }, { store: 'b' }] } }, defaultTable: 'orders' } as unknown as DashboardDef;

describe('B4 · a real two-table session: a check must name a table, which a note cannot do yet', () => {
  async function twoTables() {
    const session = buildDashboard(TWO_TABLES).createSession();
    const picked = await session.dispatch({ verb: 'select', viewId: 'regions', field: 'region', value: 'South', cause } as never);
    if (!picked.ok) throw new Error('the pick was refused');
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    return { session, view, at: picked.commit!.id, state: view.getState() };
  }
  it('the tables known: no box for any link, one line; the save lands with no claim', async () => {
    const { session, view, at, state } = await twoTables();
    const tables = state.tables!.map((t) => t.name);
    expect(tables).toEqual(['orders', 'stores']);
    const { container } = render(<NoteCell note={{ id: 'n1', prose: [], proposals: [] }} fresh world={mentionWorldOf(state)} linkables={linkablesOf(state)} tables={tables} by="you" onDescribe={(id, slot, record) => view.describe(`note:${id}`, slot, record)} />);
    fireEvent.change(container.querySelector('textarea')!, { target: { value: `[3](#${at}) of [6 orders](#${at})` } });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(container.querySelector('.vzf-note-checks ul')!.textContent).toBe('this dashboard has several tables; a check must name one, which a note cannot do yet');
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    await waitFor(() => expect(container.querySelector('form')).toBeNull());
    expect((session.commits('anywhere').at(-1)!.value as { refs: readonly { claim?: unknown }[] }).refs.map((r) => r.claim)).toEqual([undefined, undefined]);
    view.dispose();
  });
  it('the tables not known (an older host): the box is offered, the save is refused with the door\'s own sentence, and the draft and the box stay', async () => {
    const { view, at, state } = await twoTables();
    const { container } = render(<NoteCell note={{ id: 'n1', prose: [], proposals: [] }} fresh world={mentionWorldOf(state)} linkables={linkablesOf(state)} by="you" onDescribe={(id, slot, record) => view.describe(`note:${id}`, slot, record)} />);
    fireEvent.change(container.querySelector('textarea')!, { target: { value: `[3](#${at})` } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'check this number: 3 in “3”' }));
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('claims a count of rows but names no table, and the dashboard holds 2 tables'));
    expect((container.querySelector('textarea') as HTMLTextAreaElement).value).toBe(`[3](#${at})`);
    expect((screen.getByRole('checkbox', { name: 'check this number: 3 in “3”' }) as HTMLInputElement).checked).toBe(true);
    view.dispose();
  });
});

describe('through the real path: buildDashboard → session → the cockpit view → the note cell', () => {
  it.each([
    ['typed rows (8 formal of 40)', makeDashboardDef(), { viewId: 'bar', field: 'category', value: 'Formal' }, 8],
    ['untyped inline rows (3 in the South)', INLINE, { viewId: 'regions', field: 'region', value: 'South' }, 3],
  ])('%s: a saved [n](#at) with the check on lands with the person as the cause and reads the served status', async (_name, def, pick, count) => {
    const session = buildDashboard(def).createSession();
    const picked = await session.dispatch({ verb: 'select', ...pick, cause } as never);
    if (!picked.ok) throw new Error('the pick was refused');
    const at = picked.commit!.id;
    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const first = view.getState();
    const { container } = render(<NoteCell note={{ id: 'n1', prose: [], proposals: [] }} fresh world={mentionWorldOf(first)} linkables={linkablesOf(first)} by="you" onDescribe={(id, slot, record) => view.describe(`note:${id}`, slot, record)} />);
    fireEvent.change(container.querySelector('textarea')!, { target: { value: `[${count}](#${at}) is the count` } });
    fireEvent.click(screen.getByRole('checkbox', { name: `check this number: ${count} in “${count}”` }));
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!);
    });
    await waitFor(() => expect(container.querySelector('form')).toBeNull());
    const landedCommit = session.commits('anywhere').at(-1)!;
    expect(landedCommit.cause.requestedBy).toBe('user');
    expect((landedCommit.value as { refs: unknown }).refs).toEqual([{ span: [0, String(count).length], commit: at, label: expect.any(String), claim: { measure: 'rows', value: count } }]);
    cleanup();

    await view.refresh();
    const now = view.getState();
    render(<NoteCell note={now.notes![0]!} world={mentionWorldOf(now)} linkables={linkablesOf(now)} onDescribe={vi.fn()} />);
    expect(screen.getByRole('button', { name: `${count} (holds at #${at})` })).toBeTruthy();
    view.dispose();
  });
});
