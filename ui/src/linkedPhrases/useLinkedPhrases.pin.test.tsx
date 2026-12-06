// @vitest-environment jsdom
/**
 * A PRESS PINS A PHRASE'S ROWS LIT — the toggle a button whose press does
 * nothing else wears (`LinkedPhrase.pin`): a story's cited selection.
 *
 * | case | before | after |
 * |---|---|---|
 * | a press (a click, Enter / Space on the button) | did nothing | the hover is the phrase's rows, kept; `aria-pressed` true |
 * | pressing it again | — | lets go: the hover is `null`, `aria-pressed` false |
 * | Escape on the pinned phrase | — | lets go; another key, or Escape on a phrase not pinned, changes nothing |
 * | a touch tap (where hover cannot happen) | nothing lit | pinned; the voice still never speaks for the touch |
 * | the pointer passes over another phrase while one is pinned | — | its rows show while it lasts; on leaving the pinned rows return |
 * | a chart mark entered and left while pinned | the hover went to `null` while `aria-pressed` stayed true, nothing lit | the mark's rows show while it lasts; on leaving the pinned rows return; still pressed |
 * | pressing another phrase while one is pinned | — | the pin moves to it |
 * | another text pins (a second strip on the same dashboard) | — | this phrase's `aria-pressed` turns false; its later undraw or unmount leaves the other's pin alone |
 * | the pinned phrase's rows change | — | the new rows stay lit |
 * | the pinned phrase's rows are read again (the cursor moved) | the phrase was not drawn and the pin went | the same button stays, `aria-pressed` true, no press; the pin is off the charts (nothing stale lit) and comes back with the new rows |
 * | another text pins while this one's rows are read | — | the other's pin stands; the new rows do not take it back |
 * | the pinned phrase stops being drawn | — | lets go |
 * | the text's moment ends (`active` true → false) | — | lets go; staying active, becoming active, or `active` absent: the pin stays |
 * | a clicked phrase keeps focus after its moment ends, then rows arrive | the voice still held the focus and lit the rows on every later moment | nothing lit; only a fresh focus or pointer lights it |
 * | a Tab (or a resting pointer) onto a phrase of a text that then becomes active | (5865432: every text forgot on every change, so it went dark) | lit when its rows arrive |
 * | keyboard focus on a phrase whose rows are read again within one moment | — | still lit when they arrive (the voice holds it) |
 * | the moment ends after a chart took the dashboard's hover | (the text's take-back cleared the chart's hover) | the chart's hover stays; the text's later blur says nothing |
 * | the text unmounts while pinned | — | lets go |
 * | a phrase the session refused, or no linking | — | no pin |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { JSX } from 'react';
import type { SavedRowsResult } from 'vizfootprint/session';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { createDashboardHover, useDashboardHover, useDashboardPin, useLinkedPhrases, type DashboardHover, type PhraseLinking } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

const ok = (savedId: string, rowIds: string[]): SavedRowsResult => ({ ok: true, savedId, name: savedId, table: 'd', rowIds, related: [], views: [{ viewId: 'v', table: 'd', reach: 'rows', held: rowIds.length, drawn: rowIds.length }] });
const on = (ids: string[]) => ({ table: 'd', ids });

/** Buttons for each cited id, wearing the voice's handlers and the pin, as the story strip's citations do. */
function Cites({ hover, rows, ids, linked = true, active }: { readonly hover: DashboardHover; readonly rows: Readonly<Record<string, SavedRowsResult>>; readonly ids: readonly string[]; readonly linked?: boolean; readonly active?: boolean }): JSX.Element {
  const keys = useDashboardHover(hover);
  const pinned = useDashboardPin(hover);
  const linking: PhraseLinking | undefined = linked ? { hover: keys, setHover: hover.set, pinned, setPin: hover.pin, rowsOf: (id) => rows[id] } : undefined;
  const phrase = useLinkedPhrases(linking, active === undefined ? {} : { active });
  return (
    <>
      {ids.map((id, i) => {
        const p = phrase(String(i), id);
        return (
          <button key={id} type="button" data-id={id} data-pin={p?.pin === undefined ? 'none' : 'pin'} data-reading={p?.reading} {...p?.handlers} onClick={p?.pin?.onClick} onKeyDown={p?.pin?.onKeyDown} aria-pressed={p?.pin?.['aria-pressed']}>
            {id}
          </button>
        );
      })}
    </>
  );
}

const ROWS = { p1: ok('p1', ['r1', 'r2']), p2: ok('p2', ['r4']) };
const cite = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-id="${id}"]`)!;

describe('a press pins the lighting', () => {
  it('a press keeps the rows lit; pressing again lets go', () => {
    const hover = createDashboardHover();
    const { container } = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    expect(cite(container, 'p1').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(cite(container, 'p1'));
    expect([hover.get(), cite(container, 'p1').getAttribute('aria-pressed')]).toEqual([on(['r1', 'r2']), 'true']);
    fireEvent.click(cite(container, 'p1'));
    expect([hover.get(), cite(container, 'p1').getAttribute('aria-pressed')]).toEqual([null, 'false']);
  });

  it('Escape on the pinned phrase lets go; another key, or Escape on a phrase not pinned, changes nothing', () => {
    const hover = createDashboardHover();
    const { container } = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    fireEvent.click(cite(container, 'p1'));
    fireEvent.keyDown(cite(container, 'p1'), { key: 'a' });
    fireEvent.keyDown(cite(container, 'p2'), { key: 'Escape' });
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    fireEvent.keyDown(cite(container, 'p1'), { key: 'Escape' });
    expect([hover.get(), cite(container, 'p1').getAttribute('aria-pressed')]).toEqual([null, 'false']);
  });

  it('a touch tap pins, and the voice still never speaks for the touch', () => {
    const hover = createDashboardHover();
    const { container } = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    const p1 = cite(container, 'p1');
    fireEvent.pointerEnter(p1, { pointerType: 'touch' });
    fireEvent.pointerDown(p1, { pointerType: 'touch' });
    fireEvent.focus(p1);
    expect(hover.get()).toBeNull();
    fireEvent.click(p1);
    fireEvent.pointerLeave(p1, { pointerType: 'touch' });
    expect(hover.get()).toEqual(on(['r1', 'r2']));
  });

  it('while pinned, the pointer over another phrase shows its rows while it lasts, then the pin returns; pressing another moves the pin', () => {
    const hover = createDashboardHover();
    const { container } = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    fireEvent.click(cite(container, 'p1'));
    fireEvent.pointerEnter(cite(container, 'p2'));
    expect(hover.get()).toEqual(on(['r4']));
    fireEvent.pointerLeave(cite(container, 'p2'));
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    fireEvent.click(cite(container, 'p2'));
    expect(hover.get()).toEqual(on(['r4']));
    expect([cite(container, 'p1').getAttribute('aria-pressed'), cite(container, 'p2').getAttribute('aria-pressed')]).toEqual(['false', 'true']);
  });

  it('a chart mark entered and left over a pin: its rows show while it lasts, then the pinned rows return, still pressed', () => {
    const hover = createDashboardHover();
    const { container } = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    fireEvent.click(cite(container, 'p1'));
    act(() => hover.set(on(['r6'])));
    expect([hover.get(), cite(container, 'p1').getAttribute('aria-pressed')]).toEqual([on(['r6']), 'true']);
    act(() => hover.set(null));
    expect([hover.get(), cite(container, 'p1').getAttribute('aria-pressed')]).toEqual([on(['r1', 'r2']), 'true']);
  });

  it('another text pinning turns this one’s aria-pressed false, and this text then leaves that pin alone', () => {
    const hover = createDashboardHover();
    const a = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    const b = render(<Cites hover={hover} rows={ROWS} ids={['p2']} />);
    fireEvent.click(cite(a.container, 'p1'));
    fireEvent.click(cite(b.container, 'p2'));
    expect([cite(a.container, 'p1').getAttribute('aria-pressed'), cite(b.container, 'p2').getAttribute('aria-pressed'), hover.get()]).toEqual(['false', 'true', on(['r4'])]);
    a.rerender(<Cites hover={hover} rows={{}} ids={['p1']} />);
    a.unmount();
    expect(hover.get()).toEqual(on(['r4']));
  });

  it('the pinned phrase’s rows change: the new rows stay lit; it stops being drawn: it lets go', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    fireEvent.click(cite(view.container, 'p1'));
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r3']) }} ids={['p1']} />);
    expect(hover.get()).toEqual(on(['r3']));
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r3']) }} ids={['p1']} />);
    expect(hover.get()).toEqual(on(['r3']));
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r3']) }} ids={[]} />);
    expect(hover.get()).toBeNull();
  });

  it('the pinned phrase’s rows read again: the same button stays pressed with no press, nothing stale is lit, the new rows are pinned when they arrive', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    const p1 = cite(view.container, 'p1');
    fireEvent.click(p1);
    view.rerender(<Cites hover={hover} rows={{}} ids={['p1', 'p2']} />);
    expect([cite(view.container, 'p1') === p1, p1.dataset.reading, p1.getAttribute('aria-pressed'), cite(view.container, 'p2').getAttribute('aria-pressed'), hover.get()]).toEqual([true, 'true', 'true', 'false', null]);
    fireEvent.click(p1);
    fireEvent.keyDown(p1, { key: 'Escape' });
    expect([p1.getAttribute('aria-pressed'), hover.get()]).toEqual(['true', null]);
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r5']) }} ids={['p1', 'p2']} />);
    expect([p1.dataset.reading, p1.getAttribute('aria-pressed'), hover.get()]).toEqual([undefined, 'true', on(['r5'])]);
  });

  it('another text pinning while this one’s rows are read keeps the other’s pin', () => {
    const hover = createDashboardHover();
    const a = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    const b = render(<Cites hover={hover} rows={ROWS} ids={['p2']} />);
    fireEvent.click(cite(a.container, 'p1'));
    a.rerender(<Cites hover={hover} rows={{}} ids={['p1']} />);
    fireEvent.click(cite(b.container, 'p2'));
    a.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    expect([hover.get(), cite(a.container, 'p1').getAttribute('aria-pressed')]).toEqual([on(['r4']), 'false']);
  });

  it('a press on another phrase of the same text while one’s rows are read moves the pin there', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    fireEvent.click(cite(view.container, 'p1'));
    view.rerender(<Cites hover={hover} rows={{ p2: ROWS.p2 }} ids={['p1', 'p2']} />);
    fireEvent.click(cite(view.container, 'p2'));
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} />);
    expect([hover.get(), cite(view.container, 'p1').getAttribute('aria-pressed'), cite(view.container, 'p2').getAttribute('aria-pressed')]).toEqual([on(['r4']), 'false', 'true']);
  });

  it('the text’s moment ending (active true → false) lets the pin go; staying active, or becoming active, keeps it; an end with nothing pinned, or another text’s pin, changes nothing', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} active={false} />);
    fireEvent.click(cite(view.container, 'p1'));
    // becoming active, then staying so: nothing is let go
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active={false} />);
    expect([hover.get(), cite(view.container, 'p1').getAttribute('aria-pressed')]).toEqual([null, 'false']);
    // staying inactive: nothing more
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active={false} />);
    const other = render(<Cites hover={hover} rows={ROWS} ids={['p2']} />);
    fireEvent.click(cite(other.container, 'p2'));
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active={false} />);
    expect(hover.get()).toEqual(on(['r4']));
  });

  it('absent `active` is always active: a text that never says so never lets go by it', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    fireEvent.click(cite(view.container, 'p1'));
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    expect(hover.get()).toEqual(on(['r1', 'r2']));
  });

  it('a clicked phrase keeps focus after its moment ends: later rows light nothing; a fresh focus or pointer does', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    const p1 = cite(view.container, 'p1');
    // a mouse click: the pointer enters, the press focuses and pins, the pointer moves away; focus stays on the button
    fireEvent.pointerEnter(p1, { pointerType: 'mouse' });
    fireEvent.pointerDown(p1, { pointerType: 'mouse' });
    fireEvent.focus(p1);
    fireEvent.click(p1);
    fireEvent.pointerLeave(p1, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    // the reader scrolls on: this text's moment ends and the rows are read again, then arrive, again and again
    view.rerender(<Cites hover={hover} rows={{}} ids={['p1']} active={false} />);
    expect([hover.get(), p1.getAttribute('aria-pressed')]).toEqual([null, 'false']);
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r7']) }} ids={['p1']} active={false} />);
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r8']) }} ids={['p1']} active={false} />);
    expect([hover.get(), p1.getAttribute('aria-pressed')]).toEqual([null, 'false']);
    fireEvent.pointerEnter(p1, { pointerType: 'mouse' });
    expect(hover.get()).toEqual(on(['r8']));
    fireEvent.pointerLeave(p1, { pointerType: 'mouse' });
    expect(hover.get()).toBeNull();
    fireEvent.blur(p1);
    fireEvent.keyDown(p1, { key: 'Tab' });
    fireEvent.focus(p1);
    expect(hover.get()).toEqual(on(['r8']));
  });

  it('a Tab onto a phrase of a text that then becomes active: lit when its rows arrive; a pointer resting there the same', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} active={false} />);
    const p1 = cite(view.container, 'p1');
    fireEvent.keyDown(p1, { key: 'Tab' });
    fireEvent.focus(p1);
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    // the focus scrolls the text into view: it becomes active, and the cursor moving reads its rows again
    view.rerender(<Cites hover={hover} rows={{}} ids={['p1', 'p2']} active />);
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r7']), p2: ROWS.p2 }} ids={['p1', 'p2']} active />);
    expect(hover.get()).toEqual(on(['r7']));
    fireEvent.blur(p1);
    expect(hover.get()).toBeNull();
    const p2 = cite(view.container, 'p2');
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} active={false} />);
    fireEvent.pointerEnter(p2, { pointerType: 'mouse' });
    view.rerender(<Cites hover={hover} rows={{}} ids={['p1', 'p2']} active />);
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1', 'p2']} active />);
    expect(hover.get()).toEqual(on(['r4']));
  });

  it('keyboard focus on a phrase whose rows are read again within one moment is still lit when they arrive', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    const p1 = cite(view.container, 'p1');
    fireEvent.keyDown(p1, { key: 'Tab' });
    fireEvent.focus(p1);
    view.rerender(<Cites hover={hover} rows={{}} ids={['p1']} active />);
    expect(hover.get()).toBeNull();
    view.rerender(<Cites hover={hover} rows={{ p1: ok('p1', ['r7']) }} ids={['p1']} active />);
    expect(hover.get()).toEqual(on(['r7']));
  });

  it('the moment ending takes back only the hover the text still owns: a chart’s hover put there since stays', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} active />);
    const p1 = cite(view.container, 'p1');
    fireEvent.keyDown(p1, { key: 'Tab' });
    fireEvent.focus(p1);
    expect(hover.get()).toEqual(on(['r1', 'r2']));
    // a chart's pointer takes the dashboard's hover without the text saying null
    act(() => hover.set(on(['c9'])));
    view.rerender(<Cites hover={hover} rows={ROWS} ids={['p1']} active={false} />);
    expect(hover.get()).toEqual(on(['c9']));
    // nothing of the text's is left to take back later: its blur says nothing either
    act(() => hover.set(on(['c8'])));
    fireEvent.blur(p1);
    expect(hover.get()).toEqual(on(['c8']));
  });

  it('the text unmounting while pinned lets go; unmounting unpinned leaves the hover alone', () => {
    const hover = createDashboardHover();
    const view = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    fireEvent.click(cite(view.container, 'p1'));
    view.unmount();
    expect(hover.get()).toBeNull();
    const other = render(<Cites hover={hover} rows={ROWS} ids={['p1']} />);
    act(() => hover.set(on(['r9'])));
    other.unmount();
    expect(hover.get()).toEqual(on(['r9']));
  });

  it('a refused phrase, or a text with no linking, has no pin', () => {
    const hover = createDashboardHover();
    const refused = { p1: { ok: false, savedId: 'p1', reason: 'not-held', rejected: 'gone' } as SavedRowsResult };
    const a = render(<Cites hover={hover} rows={refused} ids={['p1']} />).container;
    const b = render(<Cites hover={hover} rows={ROWS} ids={['p2']} linked={false} />).container;
    expect([cite(a, 'p1').getAttribute('data-pin'), cite(b, 'p2').getAttribute('data-pin')]).toEqual(['none', 'none']);
  });
});
