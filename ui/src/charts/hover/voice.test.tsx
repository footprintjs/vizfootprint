// @vitest-environment jsdom
/**
 * What ONE chart says on the `hover` verb (`voice.ts`), over a bare chart of
 * marks. The renderers' cases through the real path are in
 * `../../contract/hover.voice.test.tsx`.
 *
 * | case                                              | says                                                    |
 * |---------------------------------------------------|---------------------------------------------------------|
 * | no voice, or a mark with no rows                  | nothing; no handlers at all                             |
 * | mouse / pen: enter, leave                         | the ids, then `null`                                    |
 * | touch: enter, leave                               | nothing                                                 |
 * | a leave with no hover standing                    | nothing                                                 |
 * | focus, blur                                       | the ids, then `null`                                    |
 * | a touch tap's focus (after its pointer has left)  | nothing, and its blur nothing; the next focus speaks    |
 * | leave A while B has focus                         | B's ids, not `null`                                     |
 * | blur B while the pointer is on A                  | A's ids                                                 |
 * | the pointed (or focused) mark is no longer drawn  | what is left, else `null` once                          |
 * | the pointed mark's rows change in an update       | its new ids; nothing while the hover is the same        |
 * | the focused mark's rows change under a pointed one | nothing; the leave then says the focused mark's new ids |
 * | a key pressed after a tap on a focused mark       | the next focus speaks                                   |
 * | a re-render that keeps the mark                   | nothing                                                 |
 * | unmount with a hover standing / with none         | `null` once / nothing                                   |
 * | the voice is taken away with a hover standing     | nothing, and no throw                                   |
 * | a focused (or pointed) mark turns PENDING          | `null` once; drawn with rows again while still held: its ids |
 * | focus or the pointer lands on a pending mark       | nothing; when it is drawn with rows: its ids            |
 * | a pending mark left (blur, leave) before its rows  | nothing then, nothing when the rows come                |
 * | a pending mark with no voice                       | no handlers                                             |
 * | pointer on A, focus on B, blur B                   | A's ids, B's ids, A's ids: a live mark speaks itself    |
 * | focus on a lit B, the pointer enters a pending P   | nothing: B stays lit; P drawn with rows: its ids        |
 * | forget, with a hover standing / with none          | `null` once / nothing; a later render re-lights nothing |
 * | forget(false): the host says the hover is not its own | nothing, then or on the blur after                    |
 * | a fresh enter or focus after forget                | its ids                                                 |
 * | a held mark the render did not note, with a lookup | the lookup's answer: its ids now, pending, or not drawn |
 * | a lookup that answers the very list the mark held  | nothing is said, however long the list                  |
 * | a held mark the render did note                    | the lookup is not asked for it                          |
 * | a mark that is ASKED FOR, while the chart renders   | the lookup is not asked: nothing is listed              |
 * | the pointer enters it / focus lands on it           | the lookup's answer, asked then                         |
 * | the lookup has no answer for it (not drawn, pending, no row) | nothing; it is not held, and its leave or blur says nothing |
 * | it is held through a render                         | asked again: new ids are said, the same list says nothing |
 * | a touch pointer on it, a touch tap's focus          | nothing, and the lookup is not asked                    |
 * | asked for with no voice, or with no lookup          | no handlers / nothing                                   |
 */
import { useRef, type JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { hoverPort, markHover, useHoverVoice, type HoverPort, type HoverVoice } from './index.js';

polyfillPointerEvent();
afterEach(cleanup);

type Mode = 'both' | 'pointer' | 'focus' | 'pending';
interface Mark { readonly ids: readonly string[]; readonly mode?: Mode; readonly name?: string }

function Marks({ port, marks, onVoice }: { readonly port: HoverPort; readonly marks: readonly Mark[]; readonly onVoice?: (voice: HoverVoice) => void }) {
  const voice = useHoverVoice(port);
  onVoice?.(voice);
  return (
    <svg>
      {marks.map((m, i) => {
        const h = markHover(port, m.ids);
        const name = m.name ?? m.ids.join();
        const handlers = m.mode === 'pending' ? voice.pending(name) : voice[m.mode ?? 'both'](h, name);
        // a named mark is one element across its states (its rows, pending), as a phrase is
        return <rect key={m.name ?? `${String(i)}:${m.ids.join()}`} data-ids={m.ids.join()} data-name={m.name} tabIndex={0} {...handlers} />;
      })}
    </svg>
  );
}

const A: Mark = { ids: ['a1', 'a2'] };
const B: Mark = { ids: ['b'] };

function chart(marks: readonly Mark[], say: HoverPort['say'] = vi.fn()) {
  const view = render(<Marks port={hoverPort(null, say)} marks={marks} />);
  const mark = (m: Mark): Element => view.container.querySelector(`[data-ids="${m.ids.join()}"]`)!;
  return { ...view, mark, say: say as ReturnType<typeof vi.fn>, redraw: (next: readonly Mark[], port = hoverPort(null, say)) => view.rerender(<Marks port={port} marks={next} />) };
}

describe('what a chart says', () => {
  it('nothing, with no voice or for a mark with no rows', () => {
    const { container, unmount } = render(<Marks port={hoverPort(null)} marks={[A, { ids: ['p'], mode: 'pointer' }, { ids: ['f'], mode: 'focus' }]} />);
    // a port with no voice: every mark is drawn with no handler, so these reach nobody
    for (const rect of container.querySelectorAll('rect')) {
      fireEvent.pointerEnter(rect);
      fireEvent.focus(rect);
    }
    unmount();
    const say = vi.fn();
    const empty = chart([{ ids: [] }, { ids: [], mode: 'pointer' }, { ids: [], mode: 'focus' }], say);
    for (const rect of empty.container.querySelectorAll('rect')) {
      fireEvent.pointerEnter(rect);
      fireEvent.focus(rect);
    }
    expect(say).not.toHaveBeenCalled();
  });

  it.each(['mouse', 'pen'])('a %s pointer: the ids on enter, null on leave', (pointerType) => {
    const { mark, say } = chart([A]);
    fireEvent.pointerEnter(mark(A), { pointerType });
    fireEvent.pointerLeave(mark(A), { pointerType });
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [null]]);
  });

  it('a touch pointer says nothing, and a leave with no hover standing says nothing', () => {
    const { mark, say } = chart([A, { ...B, mode: 'pointer' }]);
    fireEvent.pointerEnter(mark(A), { pointerType: 'touch' });
    fireEvent.pointerLeave(mark(A), { pointerType: 'touch' });
    fireEvent.pointerLeave(mark(B));
    expect(say).not.toHaveBeenCalled();
  });

  it('focus says the ids and blur says null', () => {
    const { mark, say } = chart([{ ...A, mode: 'focus' }]);
    fireEvent.focus(mark(A));
    fireEvent.blur(mark(A));
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [null]]);
  });

  it('a touch tap that focuses a mark says nothing; the next focus speaks', () => {
    const { mark, say } = chart([A, B]);
    // a tap: the pointer enters, presses and leaves, and only then does focus land
    fireEvent.pointerEnter(mark(A), { pointerType: 'touch' });
    fireEvent.pointerDown(mark(A), { pointerType: 'touch' });
    fireEvent.pointerLeave(mark(A), { pointerType: 'touch' });
    fireEvent.focus(mark(A));
    fireEvent.blur(mark(A));
    expect(say).not.toHaveBeenCalled();
    fireEvent.focus(mark(B));
    expect(say.mock.calls).toEqual([[['b']]]);
  });

  it('a tap on a mark that already has focus lands no focus; a key pressed after it lets the next focus speak', () => {
    const { mark, say } = chart([A, B]);
    fireEvent.focus(mark(A));
    fireEvent.pointerDown(mark(A), { pointerType: 'touch' });
    // Tab: its keydown lands on the focused mark, then focus moves
    fireEvent.keyDown(mark(A), { key: 'Tab' });
    fireEvent.blur(mark(A));
    fireEvent.focus(mark(B));
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [null], [['b']]]);
  });

  it('leaving A while B has focus says B; blurring B under the pointer on A says A', () => {
    const { mark, say } = chart([A, B]);
    fireEvent.focus(mark(B));
    fireEvent.pointerEnter(mark(A));
    fireEvent.pointerLeave(mark(A));
    expect(say.mock.calls).toEqual([[['b']], [['a1', 'a2']], [['b']]]);
    say.mockClear();
    fireEvent.pointerEnter(mark(A));
    fireEvent.blur(mark(B));
    fireEvent.pointerLeave(mark(A));
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [['a1', 'a2']], [null]]);
  });
});

describe('no hover is left standing', () => {
  it('the pointed mark is no longer drawn: null, once; the unmount after it says nothing', () => {
    const { mark, say, redraw, unmount } = chart([A, B]);
    fireEvent.pointerEnter(mark(B));
    redraw([A]);
    expect(say.mock.calls).toEqual([[['b']], [null]]);
    redraw([A]);
    unmount();
    expect(say.mock.calls).toEqual([[['b']], [null]]);
  });

  it('the focused mark is no longer drawn: null; a pointed one still drawn: its ids', () => {
    const { mark, say, redraw } = chart([A, B]);
    fireEvent.focus(mark(B));
    redraw([A]);
    expect(say.mock.calls).toEqual([[['b']], [null]]);
    say.mockClear();
    fireEvent.focus(mark(A));
    redraw([A, B]);
    fireEvent.pointerEnter(mark(B));
    redraw([A]);
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [['b']], [['a1', 'a2']]]);
  });

  it('the pointed mark whose rows change says its new ids; null only once it is gone', () => {
    const named = (ids: readonly string[]): Mark => ({ ids, name: 'bar' });
    const { mark, say, redraw } = chart([named(['a1'])]);
    fireEvent.pointerEnter(mark(named(['a1'])));
    redraw([named(['a1', 'a3'])]);
    redraw([named(['a1', 'a3'])]);
    redraw([]);
    expect(say.mock.calls).toEqual([[['a1']], [['a1', 'a3']], [null]]);
  });

  it('the focused mark whose rows change under a pointed one says nothing until the pointer leaves', () => {
    const focusedB = (ids: readonly string[]): Mark => ({ ids, name: 'B' });
    const { mark, say, redraw } = chart([A, focusedB(['b'])]);
    fireEvent.focus(mark(focusedB(['b'])));
    fireEvent.pointerEnter(mark(A));
    redraw([A, focusedB(['b', 'c'])]);
    fireEvent.pointerLeave(mark(A));
    expect(say.mock.calls).toEqual([[['b']], [['a1', 'a2']], [['b', 'c']]]);
  });

  it('a re-render that keeps the mark says nothing', () => {
    const { mark, say, redraw } = chart([A, B]);
    fireEvent.pointerEnter(mark(A));
    redraw([B, A]);
    expect(say.mock.calls).toEqual([[['a1', 'a2']]]);
  });

  it('unmount with a hover standing says null once; with none, nothing', () => {
    const first = chart([A]);
    fireEvent.pointerEnter(first.mark(A));
    first.unmount();
    expect(first.say.mock.calls).toEqual([[['a1', 'a2']], [null]]);
    const second = chart([A]);
    fireEvent.pointerEnter(second.mark(A));
    fireEvent.pointerLeave(second.mark(A));
    second.unmount();
    expect(second.say.mock.calls).toEqual([[['a1', 'a2']], [null]]);
  });

  it('the voice taken away with a hover standing: nothing is said, and nothing throws', () => {
    const { mark, say, redraw, unmount } = chart([A]);
    fireEvent.pointerEnter(mark(A));
    redraw([A], hoverPort(null));
    unmount();
    expect(say.mock.calls).toEqual([[['a1', 'a2']]]);
  });
});

describe('a pending mark: drawn, held, its rows not known yet', () => {
  const P = (ids: readonly string[], pending = false): Mark => ({ ids, name: 'P', ...(pending ? { mode: 'pending' as const } : {}) });

  it('a focused mark turns pending: null once; drawn with rows while still focused, its rows; a pointed one the same', () => {
    const { container, say, redraw } = chart([P(['p1'])]);
    const el = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(el);
    redraw([P([], true)]);
    redraw([P([], true)]);
    redraw([P(['p2'])]);
    expect(say.mock.calls).toEqual([[['p1']], [null], [['p2']]]);
    fireEvent.blur(el);
    say.mockClear();
    fireEvent.pointerEnter(el);
    redraw([P([], true)]);
    redraw([P(['p3'])]);
    expect(say.mock.calls).toEqual([[['p2']], [null], [['p3']]]);
  });

  it('focus or the pointer landing on a pending mark says nothing; its rows, when drawn, are said', () => {
    const { container, say, redraw } = chart([P([], true)]);
    const el = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(el);
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    expect(say).not.toHaveBeenCalled();
    redraw([P(['p1'])]);
    expect(say.mock.calls).toEqual([[['p1']]]);
  });

  it('a pending mark left before its rows come says nothing, then or after', () => {
    const { container, say, redraw } = chart([P([], true)]);
    const el = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(el);
    fireEvent.blur(el);
    fireEvent.pointerEnter(el);
    fireEvent.pointerLeave(el);
    redraw([P(['p1'])]);
    expect(say).not.toHaveBeenCalled();
  });

  it('with no voice a pending mark has no handlers', () => {
    const { container } = render(<Marks port={hoverPort(null)} marks={[P([], true)]} />);
    const el = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(el);
    expect(el.getAttribute('tabindex')).toBe('0');
  });
});

describe('a live mark speaks itself; a pending one never takes a hover back', () => {
  const P = (ids: readonly string[], pending = false): Mark => ({ ids, name: 'P', ...(pending ? { mode: 'pending' as const } : {}) });

  it('pointer on A, focus on B, blur B: A, B, A', () => {
    const { mark, say } = chart([A, B]);
    fireEvent.pointerEnter(mark(A));
    fireEvent.focus(mark(B));
    fireEvent.blur(mark(B));
    expect(say.mock.calls).toEqual([[['a1', 'a2']], [['b']], [['a1', 'a2']]]);
  });

  it('focus on a lit B, the pointer entering a pending P says nothing: B stays lit; P drawn with rows says them', () => {
    const { container, mark, say, redraw } = chart([B, P([], true)]);
    const p = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(mark(B));
    fireEvent.pointerEnter(p);
    expect(say.mock.calls).toEqual([[['b']]]);
    redraw([B, P(['p1'])]);
    expect(say.mock.calls).toEqual([[['b']], [['p1']]]);
    // pending again under the pointer: its own hover gives way to what is still held, B's focus
    redraw([B, P([], true)]);
    expect(say.mock.calls).toEqual([[['b']], [['p1']], [['b']]]);
  });

  it('the pointer leaving a pending P while B has focus says B', () => {
    const { container, mark, say } = chart([B, P([], true)]);
    const p = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(mark(B));
    fireEvent.pointerEnter(p);
    fireEvent.pointerLeave(p);
    expect(say.mock.calls).toEqual([[['b']], [['b']]]);
  });
});

describe('forget: the host lets go of what the voice holds', () => {
  const P = (ids: readonly string[], pending = false): Mark => ({ ids, name: 'P', ...(pending ? { mode: 'pending' as const } : {}) });

  function held(marks: readonly Mark[]) {
    let voice: HoverVoice | undefined;
    const say = vi.fn();
    const view = render(<Marks port={hoverPort(null, say)} marks={marks} onVoice={(v) => (voice = v)} />);
    return { ...view, say, forget: (takeBack?: boolean) => voice!.forget(takeBack), redraw: (next: readonly Mark[]) => view.rerender(<Marks port={hoverPort(null, say)} marks={next} onVoice={(v) => (voice = v)} />) };
  }

  it('with a hover standing: null once; a later render re-lights nothing; the blur and leave after say nothing', () => {
    const { container, say, forget, redraw } = held([P(['p1'])]);
    const p = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(p);
    fireEvent.pointerEnter(p);
    forget();
    redraw([P(['p2'])]);
    fireEvent.blur(p);
    fireEvent.pointerLeave(p);
    expect(say.mock.calls).toEqual([[['p1']], [['p1']], [null]]);
  });

  it('forget(false), the hover no longer the voice’s own: it says nothing, then or on the blur after', () => {
    const { container, say, forget } = held([P(['p1'])]);
    const p = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(p);
    forget(false);
    fireEvent.blur(p);
    expect(say.mock.calls).toEqual([[['p1']]]);
  });

  it('a pending mark held when forgotten is not lit when its rows arrive; a fresh focus lights it', () => {
    const { container, say, forget, redraw } = held([P([], true)]);
    const p = container.querySelector('[data-name="P"]')!;
    fireEvent.focus(p);
    forget();
    redraw([P(['p1'])]);
    expect(say).not.toHaveBeenCalled();
    fireEvent.blur(p);
    fireEvent.focus(p);
    expect(say.mock.calls).toEqual([[['p1']]]);
  });
});

describe('useHoverVoice — a chart that does not note every mark on every render (`DrawnMarks`)', () => {
  /** A chart that draws its mark once and keeps the element: later renders note nothing, and the voice asks `drawn`. */
  function Kept({ port, drawn, noted }: { port: HoverPort; drawn: (mark: string) => readonly string[] | null | undefined; noted?: readonly string[] }) {
    const voice = useHoverVoice(port, drawn);
    const kept = useRef<JSX.Element | null>(null);
    kept.current ??= <button data-testid="kept" {...voice.both(markHover(port, ['r1']), 'kept')}>kept</button>;
    return <div>{kept.current}{noted === undefined ? null : <span {...voice.pointer(markHover(port, noted), 'kept')} />}</div>;
  }

  it("says the lookup's answer for the held mark: new ids, nothing while pending, and null once it is not drawn", () => {
    const say = vi.fn();
    const port = hoverPort(null, say);
    const ids = ['r1'];
    const view = render(<Kept port={port} drawn={() => ids} />);
    fireEvent.pointerEnter(view.getByTestId('kept'), { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['r1']]]);
    // the same ids, in another list of the same length: nothing is said
    view.rerender(<Kept port={port} drawn={() => ['r1']} />);
    expect(say).toHaveBeenCalledTimes(1);
    // a longer and a different list are new ids
    view.rerender(<Kept port={port} drawn={() => ['r1', 'r2']} />);
    view.rerender(<Kept port={port} drawn={() => ['r1', 'r9']} />);
    expect(say.mock.calls.slice(1)).toEqual([[['r1', 'r2']], [['r1', 'r9']]]);
    // pending: the hover it said is taken back; then its rows come
    view.rerender(<Kept port={port} drawn={() => null} />);
    expect(say.mock.calls.at(-1)).toEqual([null]);
    view.rerender(<Kept port={port} drawn={() => ['r3']} />);
    expect(say.mock.calls.at(-1)).toEqual([['r3']]);
    // not drawn any more
    view.rerender(<Kept port={port} drawn={() => undefined} />);
    expect(say.mock.calls.at(-1)).toEqual([null]);
    expect(say).toHaveBeenCalledTimes(6);
  });

  it('asks the lookup only for a held mark, and not for one the render noted', () => {
    const say = vi.fn();
    const port = hoverPort(null, say);
    const drawn = vi.fn(() => ['r1']);
    const view = render(<Kept port={port} drawn={drawn} />);
    // nothing is held: nothing is asked
    view.rerender(<Kept port={port} drawn={drawn} />);
    expect(drawn).not.toHaveBeenCalled();
    fireEvent.pointerEnter(view.getByTestId('kept'), { pointerType: 'mouse' });
    view.rerender(<Kept port={port} drawn={drawn} />);
    expect(drawn.mock.calls).toEqual([['kept']]);
    // the render notes the mark itself, with other rows: its word, and the lookup is left alone
    drawn.mockClear();
    view.rerender(<Kept port={port} drawn={drawn} noted={['r7']} />);
    expect(drawn).not.toHaveBeenCalled();
    expect(say.mock.calls.at(-1)).toEqual([['r7']]);
  });
});

describe('useHoverVoice: a mark that is asked for (`pointerAsked`, `focusAsked`)', () => {
  type Answer = readonly string[] | null | undefined;
  /** A chart with one mark it notes (`b`, focusable) and one it only answers for when asked (`asked`: an element for the pointer, one for the focus). */
  function Asked({ port, drawn }: { port: HoverPort; drawn?: (mark: string) => Answer }) {
    const voice = useHoverVoice(port, drawn);
    return (
      <div>
        <button data-testid="b" {...voice.both(markHover(port, ['b']), 'b')}>b</button>
        <span data-testid="path" {...voice.pointerAsked('asked')} />
        <button data-testid="group" {...voice.focusAsked('asked')}>asked</button>
      </div>
    );
  }
  function asked(answer: () => Answer) {
    const say = vi.fn();
    const drawn = vi.fn((_mark: string) => answer());
    const port = hoverPort(null, say);
    const view = render(<Asked port={port} drawn={drawn} />);
    return { say, drawn, at: (id: string) => view.getByTestId(id), again: () => view.rerender(<Asked port={port} drawn={drawn} />) };
  }

  it('asks nothing while the chart renders; the pointer entering it says the answer, and its leave null', () => {
    const chart = asked(() => ['r1', 'r2']);
    chart.again();
    expect(chart.drawn).not.toHaveBeenCalled();
    fireEvent.pointerEnter(chart.at('path'), { pointerType: 'mouse' });
    expect(chart.drawn.mock.calls).toEqual([['asked']]);
    expect(chart.say.mock.calls).toEqual([[['r1', 'r2']]]);
    fireEvent.pointerLeave(chart.at('path'), { pointerType: 'mouse' });
    expect(chart.say.mock.calls.at(-1)).toEqual([null]);
  });

  it('focus on it says the answer and its blur null; a touch tap\'s focus says nothing, and the next focus speaks', () => {
    const chart = asked(() => ['r1']);
    fireEvent.focus(chart.at('group'));
    expect(chart.say.mock.calls).toEqual([[['r1']]]);
    fireEvent.blur(chart.at('group'));
    expect(chart.say.mock.calls.at(-1)).toEqual([null]);
    chart.drawn.mockClear();
    fireEvent.pointerDown(chart.at('group'), { pointerType: 'touch' });
    fireEvent.focus(chart.at('group'));
    fireEvent.blur(chart.at('group'));
    expect(chart.drawn).not.toHaveBeenCalled();
    expect(chart.say).toHaveBeenCalledTimes(2);
    fireEvent.focus(chart.at('group'));
    expect(chart.say.mock.calls.at(-1)).toEqual([['r1']]);
    // a key pressed after a tap is the keyboard's: the focus after it speaks
    fireEvent.blur(chart.at('group'));
    fireEvent.pointerDown(chart.at('group'), { pointerType: 'touch' });
    fireEvent.keyDown(chart.at('group'), { key: 'Tab' });
    fireEvent.focus(chart.at('group'));
    expect(chart.say.mock.calls.at(-1)).toEqual([['r1']]);
  });

  it('a touch pointer on it says nothing and asks nothing', () => {
    const chart = asked(() => ['r1']);
    fireEvent.pointerEnter(chart.at('path'), { pointerType: 'touch' });
    fireEvent.pointerLeave(chart.at('path'), { pointerType: 'touch' });
    expect(chart.drawn).not.toHaveBeenCalled();
    expect(chart.say).not.toHaveBeenCalled();
  });

  it.each<[string, Answer]>([['not drawn', undefined], ['pending', null]])('a mark the lookup answers %s for says nothing, is not held, and takes nothing back', (_what, answer) => {
    const chart = asked(() => answer);
    fireEvent.focus(chart.at('b'));
    expect(chart.say.mock.calls).toEqual([[['b']]]);
    fireEvent.pointerEnter(chart.at('path'), { pointerType: 'mouse' });
    fireEvent.pointerLeave(chart.at('path'), { pointerType: 'mouse' });
    // the focused mark's hover stands, and is not said again
    expect(chart.say).toHaveBeenCalledTimes(1);
    fireEvent.blur(chart.at('b'));
    fireEvent.focus(chart.at('group'));
    fireEvent.blur(chart.at('group'));
    expect(chart.say.mock.calls).toEqual([[['b']], [null]]);
  });

  it('is asked again after a render while it is held: new ids are said, the same list nothing, and gone is taken back', () => {
    let answer: Answer = ['r1'];
    const chart = asked(() => answer);
    fireEvent.pointerEnter(chart.at('path'), { pointerType: 'mouse' });
    chart.again();
    expect(chart.say).toHaveBeenCalledTimes(1);
    answer = ['r1', 'r9'];
    chart.again();
    expect(chart.say.mock.calls.at(-1)).toEqual([['r1', 'r9']]);
    answer = undefined;
    chart.again();
    expect(chart.say.mock.calls.at(-1)).toEqual([null]);
    // gone, it is no longer held: the leave after says nothing
    fireEvent.pointerLeave(chart.at('path'), { pointerType: 'mouse' });
    expect(chart.say).toHaveBeenCalledTimes(3);
  });

  it('has no handlers with no voice, and says nothing with no lookup', () => {
    const silent = render(<Asked port={hoverPort(null)} drawn={() => ['r1']} />);
    fireEvent.pointerEnter(silent.getByTestId('path'), { pointerType: 'mouse' });
    fireEvent.focus(silent.getByTestId('group'));
    silent.unmount();
    const say = vi.fn();
    const bare = render(<Asked port={hoverPort(null, say)} />);
    fireEvent.pointerEnter(bare.getByTestId('path'), { pointerType: 'mouse' });
    fireEvent.pointerLeave(bare.getByTestId('path'), { pointerType: 'mouse' });
    fireEvent.focus(bare.getByTestId('group'));
    fireEvent.blur(bare.getByTestId('group'));
    expect(say).not.toHaveBeenCalled();
  });
});
