// @vitest-environment jsdom
/**
 * The checks fieldset: every line a stored check that cannot be kept shows,
 * the line for a link the draft opened without, and the one several-tables line (the cell tests drive the rest through a
 * real session, `./NoteCell.links.test.tsx`).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { parseLinks } from 'vizfootprint/prose';
import type { MentionWorld } from 'vizfootprint/prose';
import type { ProseRefView } from '../adapter/types.js';
import { NumberChecks } from './NumberChecks.js';

afterEach(cleanup);
const WORLD: MentionWorld = { commits: new Map([['s1', 'one']]), bookmarks: new Map(), saved: new Map() };
const lines = (typed: string, refs: readonly ProseRefView[], tables?: readonly string[]) => {
  const { links } = parseLinks(typed, WORLD);
  const { container } = render(<NumberChecks links={links} marks={refs.map((ref) => ({ from: { words: links[0]!.words, ref }, checked: true }))} tables={tables} onToggle={() => undefined} />);
  return [...container.querySelectorAll('li')].map((li) => li.textContent!.trim()); // a box's label starts after the input, with a space
};

describe('NumberChecks', () => {
  it('names a stored check on a table gone, or naming none of several, before any save', () => {
    expect(lines('[3 orders](#s1)', [{ span: [0, 8], commit: 's1', claim: { measure: 'rows', value: 3, table: 'gone' } }], ['orders'])).toEqual([
      '“3 orders”: the check of 3 it carried names table “gone”, which this dashboard does not hold now; saving keeps the link without it',
      'check this number: 3 in “3 orders”',
    ]);
    expect(lines('[3 orders](#s1)', [{ span: [0, 8], commit: 's1', claim: { measure: 'rows', value: 3 } }], ['orders', 'stores'])).toEqual([
      '“3 orders”: the check of 3 it carried cannot be kept: this dashboard has several tables, and the check names none; saving keeps the link without it',
      'this dashboard has several tables; a check must name one, which a note cannot do yet',
    ]);
  });
  it('a check that already names one of several tables keeps its box, which says the table', () => {
    expect(lines('[3 orders](#s1)', [{ span: [0, 8], commit: 's1', claim: { measure: 'rows', value: 3, table: 'stores' } }], ['orders', 'stores'])).toEqual(['check this number: 3 in “3 orders” on table “stores”']);
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  });
  it('names each link the draft opened without, first, by its target\'s kind and id; with nothing else to say, the lines stand alone', () => {
    const { container } = render(<NumberChecks links={[]} marks={[]} dropped={[{ words: 'coast', ref: { span: [0, 5], saved: 'p9' } }]} onToggle={() => undefined} />);
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['“coast”: the link it carried to saved selection “p9” cannot be kept: no name a link can type reaches it here; saving keeps the words without it']);
  });
});
