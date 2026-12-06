// @vitest-environment jsdom
/**
 * ONE TEXT'S PHRASES, LINKED — the cases the dashboard test does not reach.
 *
 * | case | before | after |
 * |---|---|---|
 * | no linking | words linked by click only | no phrase linked: markup unchanged |
 * | a saved phrase whose rows are not read yet | — | unchanged; pointing lights nothing |
 * | a saved phrase the session refused (a selection it no longer holds) | — | lights nothing; its description gives the session's sentence |
 * | a DROPPED ref (the record says the selection is not held) | plain words with "not held" | the same plain words; no handlers; lights nothing even with an answer |
 * | a selection that holds no rows here | — | lights nothing (an empty id list is no hover); says "it holds no rows here" |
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
import { bothHandlers, createDashboardHover, useDashboardHover, type DashboardHover, type PhraseLinking } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

const TEXT = 'east and west and gone';
const REFS: readonly ProseRefView[] = [
  { span: [0, 4], saved: 'p1', label: 'east' },
  { span: [9, 13], saved: 'p2', label: 'west' },
  { span: [18, 22], saved: 'p3', label: 'gone', check: { status: 'not-held' } },
];

function Words({ hover, rows }: { readonly hover: DashboardHover; readonly rows: Readonly<Record<string, SavedRowsResult>> }): JSX.Element {
  const keys = useDashboardHover(hover);
  const linking: PhraseLinking = { hover: keys, setHover: hover.set, rowsOf: (id) => rows[id] };
  return <ProseText text={TEXT} refs={REFS} linking={linking} />;
}

const ok = (savedId: string, rowIds: string[]): SavedRowsResult => ({ ok: true, savedId, name: savedId, table: 'd', rowIds, shown: rowIds.length });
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
    act(() => hover.set(['r9']));
    expect(gone.hasAttribute('data-hovered')).toBe(false);
  });

  it('a selection that holds no rows here lights nothing and says so', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p1: ok('p1', []) }} />);
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toBeNull();
    expect(phrase(container, 'east').getAttribute('aria-description')).toBe('it holds no rows here');
  });

  it('the pointer leaving one phrase while another has focus keeps the focused rows; blur clears', () => {
    const hover = createDashboardHover();
    const { container } = render(<Words hover={hover} rows={{ p1: ok('p1', ['r1']), p2: ok('p2', ['r4']) }} />);
    fireEvent.focus(phrase(container, 'west'));
    fireEvent.pointerEnter(phrase(container, 'east'));
    expect(hover.get()).toEqual(['r1']);
    fireEvent.pointerLeave(phrase(container, 'east'));
    expect(hover.get()).toEqual(['r4']);
    fireEvent.blur(phrase(container, 'west'));
    expect(hover.get()).toBeNull();
  });

  it('unmounting the text takes back the hover it left standing', () => {
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} rows={{ p1: ok('p1', ['r1']) }} />);
    fireEvent.pointerEnter(phrase(view.container, 'east'));
    expect(hover.get()).toEqual(['r1']);
    view.unmount();
    expect(hover.get()).toBeNull();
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
