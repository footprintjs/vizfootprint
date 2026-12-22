/** A saved dashboard after a real page reload: a second copy of the module, with its own random name. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConversationPanel, ConversationResult, ConversationState } from './index.js';
import { contentName } from '../name/index.js';

type Library = typeof import('./index.js');
async function load(): Promise<Library> {
  vi.resetModules();
  return import('./index.js');
}

const wait: ConversationResult = {
  conversation: 'desk', resultId: 'wait', revision: 3, title: 'Wait by desk', scope: 'Library', subject: 'Queue',
  window: 'Monday', statistic: 'Median', unit: 'min', intent: 'compare', grain: 'aggregate',
  fields: ['desk', 'minutes'], rows: [{ desk: 'North', minutes: 4 }, { desk: 'South', minutes: 8 }],
};
const loans = { ...wait, resultId: 'loans', subject: 'Loans', unit: 'books' };
const returns = { ...wait, resultId: 'returns', subject: 'Returns', unit: 'books' };
const all = [wait, loans, returns];
const find = (ref: { readonly resultId: string }) => all.find(result => result.resultId === ref.resultId);
const streams = (state: ConversationState) => state.panels.map(panel => panel.resultId);

let first: Library;
let next: Library;
let saved: ConversationState;
let text: string;
const reopen = (library: Library, document = text) => library.restoreConversationDashboard('desk', document)!;
const statuses = (library: Library, state: ConversationState) => state.panels.map(panel => library.inspectPanel(state, panel, find).status);

beforeEach(async () => {
  first = await load();
  saved = all.reduce(first.addResult, first.createConversationDashboard('desk'));
  text = JSON.stringify(saved);
  next = await load();
  // each load reads the whole module again, which is slow on a busy computer
}, 60_000);

describe('a dashboard reopened after a page reload', () => {
  it('reads unavailable, never changed, though every result is the same', () => {
    expect(statuses(first, reopen(first))).toEqual(['current', 'current', 'current']);
    const state = reopen(next);
    expect(statuses(next, state)).toEqual(['unavailable', 'unavailable', 'unavailable']);
    expect(next.readPanel(state.panels[0]!, find)).toBeUndefined();
  });

  it('keeps the answers the host gives about access', () => {
    const state = reopen(next);
    const pin = state.panels[0]!;
    expect(next.inspectPanel(state, pin, () => 'expired').status).toBe('expired');
    expect(next.inspectPanel(state, pin, () => 'denied').status).toBe('denied');
    expect(next.inspectPanel(state, pin, () => ({ ...loans }))).toEqual({ status: 'unavailable' });
    expect(next.inspectPanel(state, pin, () => { throw Error('private'); }).status).toBe('failed');
  });

  it('accepts the same revision again in the old position', () => {
    const state = next.addResult(reopen(next), loans);
    expect(streams(state)).toEqual(['wait', 'loans', 'returns']);
    expect(statuses(next, state)).toEqual(['unavailable', 'current', 'unavailable']);
    expect(state.latest.map(head => head.resultId)).toEqual(['wait', 'loans', 'returns']);
    expect(reopen(next, JSON.stringify(state))).toEqual(state);
    // The stream now belongs to this page load, so a repeat changes nothing.
    expect(next.addResult(state, loans)).toBe(state);
    const everything = [wait, returns].reduce(next.addResult, state);
    expect(statuses(next, everything)).toEqual(['current', 'current', 'current']);
    // Later revisions refresh in place again.
    const refreshed = next.addResult(everything, { ...wait, revision: 4 });
    expect(streams(refreshed)).toEqual(['wait', 'loans', 'returns']);
  });

  it('keeps a dismissed panel dismissed under its new name', () => {
    const hidden = first.dismissPanel(saved, saved.panels[1]!.id);
    const state = next.addResult(reopen(next, JSON.stringify(hidden)), loans);
    expect(streams(state)).toEqual(['wait', 'returns']);
    expect(state.dismissed).toEqual([state.latest[1]!.id]);
    expect(state.dismissed).not.toEqual(hidden.dismissed);
    expect(reopen(next, JSON.stringify(state))).toEqual(state);
    expect(streams(next.addResult(state, { ...loans, revision: 4 }))).toEqual(['wait', 'returns']);
  });

  it('refuses a lower revision, and a repeat that can no longer be drawn', () => {
    const state = reopen(next);
    expect(next.addResult(state, { ...loans, revision: 2 })).toBe(state);
    expect(next.addResult(state, { ...loans, rows: [] })).toBe(state);
    const plain = JSON.parse(text) as ConversationState;
    expect(next.addResult(plain, { ...loans, rows: [] })).toBe(plain);
  });

  it('does not compare a pin and a dashboard from two page loads', () => {
    const old = reopen(next);
    const pin = old.panels[1]!;
    const state = next.addResult(old, loans);
    expect(next.inspectPanel(state, pin, find).status).toBe('unavailable');
    expect(next.inspectPanel(old, state.panels[1]!, find).status).toBe('unavailable');
    const newer = next.addResult(old, { ...loans, revision: 4 });
    expect(next.inspectPanel(newer, state.panels[1]!, find).status).toBe('unavailable');
    expect(next.inspectPanel(newer, pin, find).status).toBe('unavailable');
  });

  it('joins the two names one panel gets when two pages share a saved dashboard', () => {
    // Page one shows revision 3, page two adds revision 4 to the same document, page one receives revision 4.
    const shared = next.addResult(reopen(next), { ...loans, revision: 4 });
    expect(streams(shared)).toEqual(['wait', 'loans', 'returns', 'loans']);
    const newest = { ...loans, revision: 4 };
    const state = first.addResult(reopen(first, JSON.stringify(shared)), newest);
    expect(state.panels.map(panel => [panel.resultId, panel.revision])).toEqual([['wait', 3], ['returns', 3], ['loans', 4]]);
    const hidden = next.dismissPanel(shared, shared.panels[3]!.id);
    const gone = first.addResult(reopen(first, JSON.stringify(hidden)), newest);
    expect(streams(gone)).toEqual(['wait', 'returns']);
    for (const result of [state, gone]) expect(reopen(first, JSON.stringify(result))).toEqual(result);
  });

  it('keeps a panel dismissed when either page dismissed it, and once in the list when both did', () => {
    const newest = { ...loans, revision: 4 };
    // Page one dismisses it. Page two does not know that name and shows its own panel.
    const hidden = first.dismissPanel(saved, saved.panels[1]!.id);
    const shown = next.addResult(reopen(next, JSON.stringify(hidden)), newest);
    expect(streams(shown)).toEqual(['wait', 'returns', 'loans']);
    const both = next.dismissPanel(shown, shown.panels[2]!.id);
    for (const document of [shown, both]) {
      const state = first.addResult(reopen(first, JSON.stringify(document)), newest);
      expect(streams(state)).toEqual(['wait', 'returns']);
      expect(state.dismissed).toEqual(hidden.dismissed);
    }
  });
});

describe('what stays as it was', () => {
  it('still reads a tampered document as changed within one page load', () => {
    const [a, b] = saved.panels as [ConversationPanel, ConversationPanel];
    const forged = { ...a, snapshot: b.snapshot };
    const swap = (list: readonly unknown[]) => [forged, ...list.slice(1)];
    const state = reopen(first, JSON.stringify({ ...saved, panels: swap(saved.panels), latest: swap(saved.latest) }));
    expect(first.inspectPanel(state, state.panels[0]!, find)).toEqual({ status: 'changed' });
    expect(first.addResult(state, wait)).toBe(state);
  });

  it('does not take a token half from this page load for one of another', () => {
    const state = next.addResult(reopen(next), wait);
    const mixed = { ...state.panels[0]!, snapshot: saved.panels[0]!.snapshot };
    expect(next.readPanel(mixed, find)).toBeUndefined();
    expect(next.inspectPanel(state, mixed, find)).toEqual({ status: 'changed' });
  });

  it('does not take a pin with names from two other page loads for one of either', async () => {
    const third = await load();
    const state = third.addResult(reopen(third), wait);
    const other = next.addResult(reopen(next), wait).panels[0]!;
    const mixed = { ...saved.panels[0]!, snapshot: other.snapshot };
    expect(third.inspectPanel(state, mixed, find)).toEqual({ status: 'invalid' });
  });

  it('leaves host identities alone, before and after a reload', () => {
    const tokens = new Map<string, string>();
    const identify = (_: string, digest: string) => {
      if (!tokens.has(digest)) tokens.set(digest, crypto.randomUUID());
      return tokens.get(digest)!;
    };
    const document = JSON.stringify(first.addResult(first.createConversationDashboard('desk'), first.prepareConversationResult(wait, identify)));
    const state = reopen(next, document);
    const again = next.prepareConversationResult(wait, identify);
    expect(next.inspectPanel(state, state.panels[0]!, () => again).status).toBe('current');
    expect(next.addResult(state, again)).toBe(state);
    expect(next.inspectPanel(state, state.panels[0]!, () => wait)).toEqual({ status: 'changed' });
    // An app that moves to its own identities can replace the old names.
    expect(next.addResult(reopen(next), again).panels[0]!.id).toBe(state.panels[0]!.id);
  });

  it('reads a document saved before the mark existed as today', () => {
    const old = text.replaceAll(/local-[0-9a-f]{16}-/g, '');
    expect(old).not.toBe(text);
    const state = reopen(next, old);
    expect(statuses(next, state)).toEqual(['changed', 'changed', 'changed']);
    expect(next.addResult(state, wait)).toBe(state);
  });
});

it('gives the same result two names under two page loads, neither holding the plain digest', async () => {
  const digests: string[] = [];
  first.prepareConversationResult(wait, (_, digest) => {
    digests.push(digest.slice(-64));
    return crypto.randomUUID();
  });
  const again = next.addResult(next.createConversationDashboard('desk'), wait);
  const tokens = [saved.panels[0]!, again.panels[0]!].flatMap(panel => [panel.id, panel.snapshot]);
  expect(new Set(tokens).size).toBe(4);
  expect(digests).toHaveLength(2);
  for (const token of tokens) {
    expect(token).toMatch(/^(panel|snapshot):local-[0-9a-f]{16}-[0-9a-f]{64}$/);
    for (const digest of digests) expect(token).not.toContain(digest);
  }
  const marks = tokens.map(token => token.split('-')[1]);
  expect(marks[0]).toBe(marks[1]);
  expect(marks[2]).toBe(marks[3]);
  expect(marks[0]).not.toBe(marks[2]);
});

it('never saves the random name, or a mark that is its plain start', async () => {
  const name = '00000000-1111-4222-8333-444444444444';
  const random = vi.spyOn(crypto, 'randomUUID').mockReturnValue(name);
  const library = await load();
  const state = library.addResult(library.createConversationDashboard('desk'), wait);
  expect(random).toHaveBeenCalledTimes(1);
  random.mockRestore();
  expect(JSON.stringify(state)).not.toContain(name);
  expect(state.panels[0]!.id).toContain(`local-${contentName('data', [name]).slice(-64, -48)}-`);
});
