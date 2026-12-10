// @vitest-environment jsdom
/**
 * A STEP PHRASE, LINKED — a commit or bookmark phrase lights the rows its moment selects; its press stays a seek.
 *
 * | case | before | after |
 * |---|---|---|
 * | a page that reads no moments (`momentRowsOf` absent) | a click-to-seek link | the same markup, byte for byte; pointing lights nothing |
 * | a step whose rows are not read yet | — | lights nothing; the pointer resting on it is lit once they arrive |
 * | a step with rows | lit nothing | pointing or focus sets the hover to them; a chart pointing at them marks it; the press seeks, never pins |
 * | a bookmark | lit nothing | the same, by its own answer |
 * | a step the session refused (no selection in force) | — | lights nothing; its description is the session's sentence; the press still seeks |
 * | asked with a ref that cites nothing | — | not linked |
 * | hover | — | never recorded: the press is the only call to the host |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import type { MomentRowsResult } from 'vizfootprint/session';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { ProseText } from '../panels/ProseText.js';
import type { ProseRefView } from '../adapter/types.js';
import { createDashboardHover, useDashboardHover, useDashboardPin, useLinkedPhrases, type DashboardHover, type MomentRows, type PhraseLinking } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

const TEXT = 'the step and the mark and the empty step';
const at = (w: string): [number, number] => [TEXT.indexOf(w), TEXT.indexOf(w) + w.length];
const REFS: readonly ProseRefView[] = [
  { span: at('the step'), commit: 's2' },
  { span: at('the mark'), bookmark: 'b1', label: 'Start' },
  { span: at('the empty step'), commit: 's1' },
];
const step = (commitId: string, rowIds: string[]): MomentRowsResult => ({ ok: true, commitId, table: 'd', rowIds, related: [], views: [{ viewId: 'v', table: 'd', reach: 'rows', held: rowIds.length, drawn: rowIds.length }] });
const EMPTY: MomentRowsResult = { ok: false, commitId: 's1', reason: 'no-selection', rejected: 'no selection was in force at this step' };
const ANSWERS: Readonly<Record<string, MomentRows>> = { s2: step('s2', ['r1', 'r2']), b1: step('s3', ['r5']), s1: EMPTY };

function Words({ hover, answers, reads = true, onSeek, onBookmark }: { readonly hover: DashboardHover; readonly answers: Readonly<Record<string, MomentRows>>; readonly reads?: boolean; readonly onSeek?: (id: string) => void; readonly onBookmark?: (id: string) => void }): JSX.Element {
  const keys = useDashboardHover(hover);
  const linking: PhraseLinking = {
    hover: keys,
    setHover: hover.set,
    pinned: useDashboardPin(hover),
    setPin: hover.pin,
    rowsOf: () => undefined,
    ...(reads ? { momentRowsOf: (ref: { readonly commit?: string; readonly bookmark?: string }) => answers[ref.commit ?? ref.bookmark!] } : {}),
  };
  return <ProseText text={TEXT} refs={REFS} linking={linking} {...(onSeek === undefined ? {} : { onSeek })} {...(onBookmark === undefined ? {} : { onBookmark })} />;
}

const phrase = (c: HTMLElement, words: string) => [...c.querySelectorAll<HTMLElement>('.vzf-phrase')].find((p) => p.textContent === words)!;

describe('useLinkedPhrases — a step phrase', () => {
  it('a page that reads no moments: the markup it always had, and pointing lights nothing', () => {
    const plain = render(<ProseText text={TEXT} refs={REFS} />).container.innerHTML;
    cleanup();
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} answers={ANSWERS} reads={false} />);
    expect(view.container.innerHTML).toBe(plain);
    fireEvent.pointerEnter(phrase(view.container, 'the step'));
    expect(hover.get()).toBeNull();
  });

  it('rows not read yet: lights nothing; a pointer resting on it is lit when they arrive', () => {
    const hover = createDashboardHover();
    const view = render(<Words hover={hover} answers={{}} />);
    fireEvent.pointerEnter(phrase(view.container, 'the step'));
    expect(hover.get()).toBeNull();
    view.rerender(<Words hover={hover} answers={ANSWERS} />);
    expect(hover.get()).toEqual({ table: 'd', ids: ['r1', 'r2'] });
  });

  it('a step and a bookmark with rows: pointing and focus light them, the charts mark them back, the press seeks and never pins', () => {
    const hover = createDashboardHover();
    const onSeek = vi.fn();
    const onBookmark = vi.fn();
    const view = render(<Words hover={hover} answers={ANSWERS} onSeek={onSeek} onBookmark={onBookmark} />);
    const s = phrase(view.container, 'the step');
    const b = phrase(view.container, 'the mark');
    expect([s.getAttribute('data-vzf-link'), b.getAttribute('data-vzf-link')]).toEqual(['seek', 'seek']);
    fireEvent.pointerEnter(s);
    expect(hover.get()).toEqual({ table: 'd', ids: ['r1', 'r2'] });
    expect([s.getAttribute('data-hovered'), s.getAttribute('aria-description')]).toEqual(['all', 'all 2 rows of this phrase are pointed at']);
    fireEvent.pointerLeave(s);
    fireEvent.focus(b);
    expect(hover.get()).toEqual({ table: 'd', ids: ['r5'] });
    fireEvent.blur(b);
    act(() => hover.set({ table: 'd', ids: ['r1'] }));
    expect([s.getAttribute('data-hovered'), b.getAttribute('data-hovered')]).toEqual(['some', null]);
    act(() => hover.set(null));
    fireEvent.click(s);
    fireEvent.click(b);
    expect([onSeek.mock.calls, onBookmark.mock.calls, hover.pinned(), s.getAttribute('aria-pressed')]).toEqual([[['s2']], [['b1']], null, null]);
  });

  it('a step the session refused: lights nothing, says why, and the press still seeks', () => {
    const hover = createDashboardHover();
    const onSeek = vi.fn();
    const view = render(<Words hover={hover} answers={ANSWERS} onSeek={onSeek} />);
    const empty = phrase(view.container, 'the empty step');
    fireEvent.pointerEnter(empty);
    expect(hover.get()).toBeNull();
    expect(empty.getAttribute('aria-description')).toBe('pointing lights nothing: no selection was in force at this step');
    fireEvent.click(empty);
    expect(onSeek).toHaveBeenCalledWith('s1');
  });

  it('a ref that cites nothing is not linked', () => {
    const hover = createDashboardHover();
    let got: unknown = 'not asked';
    function Probe(): null {
      const keys = useDashboardHover(hover);
      const linked = useLinkedPhrases({ hover: keys, setHover: hover.set, pinned: null, setPin: hover.pin, rowsOf: undefined, momentRowsOf: () => undefined });
      got = linked('k', {});
      return null;
    }
    render(<Probe />);
    expect(got).toBeUndefined();
  });
});
