// @vitest-environment jsdom
/**
 * ONE TEXT'S PHRASES, LINKED — the cases the dashboard test does not reach.
 *
 * | case | before | after |
 * |---|---|---|
 * | no linking | words linked by click only | no phrase linked: markup unchanged |
 * | a saved phrase whose rows are not read yet | — | unchanged; pointing lights nothing |
 * | a page that reads no rows (`rowsOf` absent) | — | the markup it always had, at once and later; no phrase waits for rows |
 * | the pointer (or focus) still on a phrase when its rows arrive | the phrase stayed dark | its rows are said, through the one hover |
 * | a saved phrase the session refused (a selection it no longer holds) | — | lights nothing; its description gives the session's sentence |
 * | a DROPPED ref (the record says the selection is not held) | plain words with "not held" | the same plain words; no handlers; lights nothing even with an answer |
 * | a selection that holds no rows | — | lights nothing (an empty id list is no hover); says "it holds no rows" |
 * | pointing at a phrase whose rows a relation carries to another table | bare ids | the hover names the phrase's table and carries the related rows |
 * | a chart hovers ids on ANOTHER table that collide with the phrase's | the phrase was marked (`'r1'` is `'r1'`) | not marked: the ids are another table's rows |
 * | a chart hovers rows on a table a relation carried the phrase's rows to | — | marked by its rows THERE, all or some, in words |
 * | the pointer leaves while another phrase has focus | — | the focused phrase's rows stay, then blur clears |
 * | the text unmounts while a phrase is pointed | — | the hover it left standing is taken back, once |
 * | `bothHandlers` | — | each event calls both sets, the first set first; one-sided names pass through |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import type { SavedRowsResult } from 'vizfootprint/session';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { ProseText } from '../panels/ProseText.js';
import type { ProseRefView } from '../adapter/types.js';
import { bothHandlers, createDashboardHover, useDashboardHover, useDashboardPin, type DashboardHover, type PhraseLinking } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

const TEXT = 'east and west and gone';
const REFS: readonly ProseRefView[] = [
  { span: [0, 4], saved: 'p1', label: 'east' },
  { span: [9, 13], saved: 'p2', label: 'west' },
  { span: [18, 22], saved: 'p3', label: 'gone', check: { status: 'not-held' } },
];

function Words({ hover, rows, reads = true }: { readonly hover: DashboardHover; readonly rows: Readonly<Record<string, SavedRowsResult>>; readonly reads?: boolean }): JSX.Element {
  const keys = useDashboardHover(hover);
  const linking: PhraseLinking = { hover: keys, setHover: hover.set, pinned: useDashboardPin(hover), setPin: hover.pin, rowsOf: reads ? (id) => rows[id] : undefined };
  return <ProseText text={TEXT} refs={REFS} linking={linking} />;
}

const ok = (savedId: string, rowIds: string[], related: { table: string; rowIds: string[] }[] = []): SavedRowsResult => ({
  ok: true,
  savedId,
  name: savedId,
  table: 'd',
  rowIds,
  related: related.map((r) => ({ ...r, via: { near: 'id', far: 'ref' } })),
  views: [{ viewId: 'v', table: 'd', reach: 'rows', held: rowIds.length, drawn: rowIds.length }],
});
const on = (ids: string[], table = 'd') => ({ table, ids });
const phrase = (c: HTMLElement, words: string) => [...c.querySelectorAll<HTMLElement>('.vzf-phrase')].find((p) => p.textContent?.startsWith(words))!;

describe('useLinkedPhrases', () => {
  it('no linking: the markup is the markup it always had', () => {
    const plain = render(<ProseText text={TEXT} refs={REFS} />).container.innerHTML;
    cleanup();
    const hover = createDashboardHover();
    const linked = render(<Words hover={hover} rows={{}} />).container;
    expect(linked.innerHTML).toBe(plain); // nothing read yet: no phrase linked
  });

  it('a phrase whose rows are not read yet lights nothing', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{}} />);
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toBeNull();
  });

  it('a page that reads no rows: every phrase is the markup it always had, and nothing waits', () => {
    const plain = render(<ProseText text={TEXT} refs={REFS} />).container.innerHTML;
    cleanup();
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} rows={{ p1: ok('p1', ['r1']) }} reads={false} />);
    expect(view.container.innerHTML).toBe(plain);
    fireEvent.pointerEnter(phrase(view.container, 'east'));
    expect(hover.get()).toBeNull();
  });

  it('the pointer, or focus, still on a phrase when its rows arrive: its rows are said', () => {
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} rows={{}} />);
    fireEvent.pointerEnter(phrase(view.container, 'east'));
    view.rerender(<Words hover={hover} rows={{ p1: ok('p1', ['r1', 'r2']) }} />);
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    fireEvent.pointerLeave(phrase(view.container, 'east'));
    fireEvent.focus(phrase(view.container, 'east'));
    view.rerender(<Words hover={hover} rows={{}} />); // read again: dark meanwhile
    expect(hover.get()).toBeNull();
    view.rerender(<Words hover={hover} rows={{ p1: ok('p1', ['r3']) }} />);
    expect(hover.get()).toEqual(on(['r3']));
  });

  it('a phrase the session refused lights nothing and says why', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p1: { ok: false, savedId: 'p1', reason: 'not-held', rejected: 'no saved selection "p1" is held' } }} />);
    fireEvent.pointerEnter(phrase(container, 'east'));
    fireEvent.focus(phrase(container, 'east'));
    expect(hover.get()).toBeNull();
    expect(phrase(container, 'east').getAttribute('aria-description')).toBe('pointing lights nothing: no saved selection "p1" is held');
  });

  it('a dropped ref stays plain words with its sentence, and lights nothing even when rows are answered', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p3: ok('p3', ['r9']) }} />);
    const gone = phrase(container, 'gone');
    expect(gone.tagName).toBe('SPAN');
    expect(gone.textContent).toBe('gone (cited saved selection "gone", not held)');
    fireEvent.pointerEnter(gone);
    expect(hover.get()).toBeNull();
    act(() => hover.set(on(['r9'])));
    expect(gone.hasAttribute('data-hovered')).toBe(false);
  });

  it('a selection that holds no rows lights nothing and says so', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p1: ok('p1', []) }} />);
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toBeNull();
    expect(phrase(container, 'east').getAttribute('aria-description')).toBe('it holds no rows');
  });

  it('the pointer leaving one phrase while another has focus keeps the focused rows; blur clears', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p1: ok('p1', ['r1']), p2: ok('p2', ['r4']) }} />);
    fireEvent.focus(phrase(container, 'west'));
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toEqual(on(['r1']));
    fireEvent.pointerLeave(phrase(container, 'east'));
    expect(hover.get()).toEqual(on(['r4']));
    fireEvent.blur(phrase(container, 'west'));
    expect(hover.get()).toBeNull();
  });

  it('unmounting the text takes back the hover it left standing', () => {
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} rows={{ p1: ok('p1', ['r1']) }} />);
    fireEvent.pointerEnter(phrase(view.container, 'east'));
    expect(hover.get()).toEqual(on(['r1']));
    view.unmount();
    expect(hover.get()).toBeNull();
  });
});

describe('useLinkedPhrases — the hover names its table', () => {
  const carried = { p1: ok('p1', ['r1', 'r2'], [{ table: 'loans', rowIds: ['l1', 'l2', 'l3'] }]) };

  it('pointing at a phrase sets its rows on its table, with the rows a relation carried', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={carried} />);
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toEqual({ table: 'd', ids: ['r1', 'r2'], related: [{ table: 'loans', ids: ['l1', 'l2', 'l3'] }] });
  });

  it('a chart hovering ids on another table that collide with the phrase’s marks nothing', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={carried} />);
    act(() => hover.set(on(['r1', 'r2'], 'shelves')));
    expect(phrase(container, 'east').hasAttribute('data-hovered')).toBe(false);
    act(() => hover.set(on(['r1', 'r2'])));
    expect(phrase(container, 'east').getAttribute('data-hovered')).toBe('all');
  });

  it('a chart hovering rows on the table a relation carried the phrase to marks it by its rows there', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={carried} />);
    act(() => hover.set(on(['l2'], 'loans')));
    expect(phrase(container, 'east').getAttribute('data-hovered')).toBe('some');
    expect(phrase(container, 'east').getAttribute('aria-description')).toBe('1 of 3 rows of this phrase are pointed at');
    act(() => hover.set(on(['l1', 'l2', 'l3'], 'loans')));
    expect(phrase(container, 'east').getAttribute('data-hovered')).toBe('all');
  });
});

describe('bothHandlers', () => {
  it('calls both sets, the first first; a name on one side only passes through; nothing on either side is nothing', () => {
    const order: string[] = [];
    const a = { onFocus: () => order.push('a focus'), onBlur: () => order.push('a blur') };
    const b = { onFocus: () => order.push('b focus'), onPointerDown: () => order.push('b down') };
    const both = bothHandlers(a, b) as Record<string, () => void>;
    both['onFocus']!();
    both['onBlur']!();
    both['onPointerDown']!();
    expect(order).toEqual(['a focus', 'b focus', 'a blur', 'b down']);
    expect(bothHandlers(undefined, undefined)).toEqual({});
    expect(bothHandlers(a, undefined)).toEqual(a);
    expect(bothHandlers(undefined, b)).toEqual(b);
    const spy = vi.fn();
    expect(Object.keys(bothHandlers({ onBlur: undefined }, { onBlur: spy }))).toEqual(['onBlur']);
  });
});
