// @vitest-environment jsdom
/**
 * WHERE ON THE PAGE, against a jsdom page whose boxes and hit test are set by
 * hand (jsdom lays nothing out).
 *
 * | case                                         | spot                                                       |
 * |----------------------------------------------|------------------------------------------------------------|
 * | no element matches the hook                  | `no-place`, naming the selector                            |
 * | a control that takes no room                 | `no-place`                                                 |
 * | a control seen at its middle                 | found: its box, pressed at its middle; brought into view first only |
 * | a control the page holds several times       | the first drawn copy in view, else the first that can be brought into view; none drawn: the first, and its own reason |
 * | a control that must be on                    | a copy that is on; every copy off: `no-place`, saying it is switched off |
 * | covered / outside the window / no hit test / not in the page | `not-seen`, saying which                    |
 * | a chart's port answers no place               | `no-place`, the port's own sentence                        |
 * | a chart's mark out of its own view            | `reveal` asked before the first ask only, never at `again`; a port without `reveal` still answers |
 * | a value's position                            | a box of no size there, pressed at the point               |
 * | a box, pressed                                | at its middle                                              |
 * | a drag along x / up y / across a box         | left → right at mid height; floor → top at mid width; corner to corner |
 * | a drag with one end covered                   | `not-seen`                                                 |
 * | the locate question or the scroll throws       | the act rejects with that very error; nothing lands, nothing stays drawn, nothing listens |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { locatePort, noPlace, type LocateQuestion, type Place } from '../contract/locate.js';
import { countingSignal, recordingStage } from './fakes.coverage.helpers.js';
import { createPointer, whereOnPage, type Placement } from './index.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

/** Put an element on the page at a box; the hit test answers it wherever nothing else is said. */
function element(html: string, box = { left: 100, top: 100, width: 40, height: 20 }): HTMLElement {
  document.body.insertAdjacentHTML('beforeend', html);
  const el = document.body.lastElementChild as HTMLElement;
  el.getBoundingClientRect = () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON: () => box }) as DOMRect;
  el.scrollIntoView = vi.fn();
  return el;
}
const hit = (answer: (x: number, y: number) => Element | null): void => {
  document.elementFromPoint = answer;
};

const control = (selector: string, gesture: Placement['gesture'] = 'press'): Placement => ({ target: { on: 'element', selector }, gesture });

describe('a control, by its hook', () => {
  it('no element matches: no place, naming the hook', () => {
    expect(whereOnPage()(control('[data-step="back"]'), 'first')).toEqual({ found: false, status: 'no-place', says: 'the control "[data-step=\\"back\\"]" has no place on screen: no element matches it.' });
  });

  it('one that takes no room has no place', () => {
    element('<button id="b"></button>', { left: 0, top: 0, width: 0, height: 10 });
    expect(whereOnPage()(control('#b'), 'first')).toMatchObject({ status: 'no-place', says: 'the control "#b" has no place on screen: its element takes no room on the page.' });
  });

  it('seen at its middle: its box, pressed there; brought into view at once, on the first ask only', () => {
    const b = element('<button id="b"></button>');
    hit(() => b);
    const where = whereOnPage(document);
    expect(where(control('#b'), 'first')).toEqual({ found: true, box: { left: 100, top: 100, width: 40, height: 20 }, from: { x: 120, y: 110 }, to: { x: 120, y: 110 } });
    // at once, never smoothly: a page with `scroll-behavior: smooth` would be measured before its scroll ends
    expect(b.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'nearest', inline: 'nearest' });
    where(control('#b'), 'again');
    expect(b.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  const NOWHERE = { left: 0, top: 0, width: 0, height: 0 };
  const SHOWN = { left: 300, top: 100, width: 40, height: 20 };
  const scrolls = (...copies: readonly HTMLElement[]): number[] => copies.map((b) => vi.mocked(b.scrollIntoView).mock.calls.length);
  it.each<[string, (menu: HTMLElement) => void, { left: number; top: number; width: number; height: number }]>([
    ['takes no room', () => undefined, NOWHERE],
    ['is hidden', (menu) => { menu.checkVisibility = () => false; }, { left: 100, top: 100, width: 40, height: 20 }],
    ['is slid off the page', () => undefined, { left: -240, top: 100, width: 40, height: 20 }],
    ['is folded to nothing, with the page drawn over it', () => undefined, { left: 100, top: 40, width: 40, height: 20 }],
  ])('held twice, and the first %s (a closed menu keeps a copy): the one a person sees, and the menu is not scrolled to', (_, close, box) => {
    const menu = element('<button class="b"></button>', box);
    close(menu);
    const open = element('<button class="b"></button>', SHOWN);
    hit((x) => (x === 320 ? open : document.body));
    const where = whereOnPage();
    for (const ask of ['first', 'again'] as const) expect(where(control('.b'), ask)).toMatchObject({ found: true, to: { x: 320, y: 110 } });
    expect(scrolls(menu)).toEqual([0]);
  });

  it('held twice and neither in view: the first that can be brought into view; both in view: the first on the page', () => {
    const below = { left: 300, top: 4000, width: 40, height: 20 };
    const menu = element('<button class="b"></button>', { ...below, left: -240 });
    const open = element('<button class="b"></button>', below);
    const rect = open.getBoundingClientRect;
    open.scrollIntoView = vi.fn(() => { open.getBoundingClientRect = () => ({ ...rect(), ...SHOWN }); });
    hit((x) => (x === 320 ? open : document.body));
    const where = whereOnPage();
    expect(where(control('.b'), 'first')).toMatchObject({ found: true, to: { x: 320, y: 110 } });
    expect(scrolls(menu, open)).toEqual([1, 1]);
    // the menu opens over the page, and its copy comes first
    menu.getBoundingClientRect = () => ({ ...rect(), left: 10, top: 10 });
    hit((x) => (x === 30 ? menu : open));
    expect(where(control('.b'), 'first')).toMatchObject({ found: true, to: { x: 30, y: 20 } });
  });

  it('held twice and seen nowhere: the reason of the first that is drawn', () => {
    element('<button class="b"></button>', NOWHERE);
    element('<button class="b"></button>', SHOWN);
    element('<button class="b"></button>', { left: 5000, top: 0, width: 10, height: 10 });
    hit(() => document.body);
    expect(whereOnPage()(control('.b'), 'first')).toMatchObject({ status: 'not-seen', says: 'the control ".b" cannot be seen on screen, even brought into view: another element covers it.' });
  });

  it.each([
    ['disabled', '<button class="b" disabled></button>'],
    ['said to be off', '<button class="b" aria-disabled="true"></button>'],
  ])('one that must be on, and is %s: no place, and that is the reason', (_, off) => {
    const dead = element(off);
    const held = element('<div aria-disabled="true"><button class="b"></button></div>');
    hit(() => dead);
    const where = whereOnPage();
    const press: Placement = { target: { on: 'element', selector: '.b', name: 'the title of the x axis', enabled: true }, gesture: 'press' };
    expect(where(press, 'first')).toEqual({ found: false, status: 'no-place', says: 'the title of the x axis cannot be pressed: it is switched off.' });
    // asked of any control, the arrow goes to it where it stands
    expect(where(control('.b'), 'first')).toMatchObject({ found: true });
    // a copy that is on is the one
    held.removeAttribute('aria-disabled');
    const alive = held.firstElementChild as HTMLElement;
    alive.getBoundingClientRect = () => ({ ...SHOWN }) as DOMRect;
    hit(() => alive);
    expect(where(press, 'again')).toMatchObject({ found: true, to: { x: 320, y: 110 } });
    expect(where({ ...press, target: { ...press.target, selector: '.none' } as Placement['target'] }, 'first')).toMatchObject({ says: 'the title of the x axis has no place on screen: it is not on the page.' });
  });

  it('held twice and drawn nowhere: the first, and its own reason; a root that cannot list reads its one answer', () => {
    const closed = element('<button class="b"></button>', NOWHERE);
    element('<button class="b"></button>', NOWHERE);
    expect(whereOnPage()(control('.b'), 'first')).toMatchObject({ status: 'no-place', says: 'the control ".b" has no place on screen: its element takes no room on the page.' });
    expect(closed.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(whereOnPage({ querySelector: () => closed })(control('.b'), 'first')).toMatchObject({ status: 'no-place' });
  });

  it('an element with no scrollIntoView is measured where it is', () => {
    const b = element('<button id="b"></button>');
    (b as { scrollIntoView?: unknown }).scrollIntoView = undefined;
    hit(() => b);
    expect(whereOnPage()(control('#b'), 'first')).toMatchObject({ found: true });
  });

  const CASES: readonly (readonly [string, () => Element | null, string])[] = [
    ['covered', () => element('<div id="over"></div>'), 'another element covers it'],
    ['the page cannot hit-test', () => null, 'the page cannot tell whether it can be seen there'],
  ];
  it.each(CASES)('%s: not seen, saying which', (_, top, why) => {
    element('<button id="b"></button>');
    const over = top();
    hit(() => over);
    expect(whereOnPage()(control('#b'), 'first')).toEqual({ found: false, status: 'not-seen', says: `the control "#b" cannot be seen on screen, even brought into view: ${why}.` });
  });

  it('outside the window: not seen', () => {
    element('<button id="b"></button>', { left: 5000, top: 0, width: 10, height: 10 });
    hit(() => null);
    expect(whereOnPage()(control('#b'), 'first')).toMatchObject({ status: 'not-seen', says: 'the control "#b" cannot be seen on screen, even brought into view: it lies outside the window.' });
  });

  it('found under a root that is not in the page: not seen', () => {
    const root = document.createElement('div');
    root.innerHTML = '<button id="b"></button>';
    const b = root.firstElementChild as HTMLElement;
    b.getBoundingClientRect = () => ({ left: 0, top: 0, width: 10, height: 10 }) as DOMRect;
    expect(whereOnPage(root)(control('#b'), 'first')).toMatchObject({ status: 'not-seen', says: 'the control "#b" cannot be seen on screen, even brought into view: its element is not in the page.' });
  });
});

describe('a chart, through its locate port', () => {
  const answering = (place: (question: LocateQuestion) => Place) => {
    const port = locatePort();
    port.attach(place);
    return port;
  };
  const chart = (question: LocateQuestion, gesture: Placement['gesture'], port = answering(() => ({ found: true, kind: 'box', box: { left: 10, top: 20, width: 80, height: 60 } }))): Placement => ({ target: { on: 'chart', locate: port, question, element: '#chart' }, gesture });
  const RANGE_X: LocateQuestion = { kind: 'range', channel: 'x', from: 1, to: 2 };
  const RANGE_Y: LocateQuestion = { kind: 'range', channel: 'y', from: 1, to: 2 };

  it('no element matches the chart selector: no place', () => {
    expect(whereOnPage()(chart(RANGE_X, 'drag'), 'first')).toEqual({ found: false, status: 'no-place', says: 'the x range 1 to 2 has no place on screen: no element matches the chart\'s selector "#chart".' });
  });

  it('the port answers no place: its own sentence', () => {
    const svg = element('<div id="chart"></div>');
    hit(() => svg);
    const question: LocateQuestion = { kind: 'value', channel: 'x', value: 3, field: 'price' };
    expect(whereOnPage()(chart(question, 'press', answering((q) => noPlace(q, 'other-field'))), 'first')).toEqual({ found: false, status: 'no-place', says: 'the x value 3 of "price" has no place on screen: the chart does not show that field there.' });
    expect(whereOnPage()(chart(question, 'press', locatePort()), 'first')).toMatchObject({ says: 'the x value 3 of "price" has no place on screen: no chart is answering this port.' });
  });

  it('the port\'s reveal step is asked on the first ask only, before the place is read; never on the ask again', () => {
    const svg = element('<div id="chart"></div>');
    hit(() => svg);
    const steps: string[] = [];
    const port = locatePort();
    port.attach(
      () => (steps.push('locate'), { found: true, kind: 'box', box: { left: 10, top: 20, width: 80, height: 60 } }),
      (question) => void steps.push(`reveal ${JSON.stringify(question)}`),
    );
    const where = whereOnPage();
    expect(where(chart(RANGE_X, 'press', port), 'first')).toMatchObject({ found: true });
    expect(steps).toEqual([`reveal ${JSON.stringify(RANGE_X)}`, 'locate']);
    expect(where(chart(RANGE_X, 'press', port), 'again')).toMatchObject({ found: true });
    expect(steps).toEqual([`reveal ${JSON.stringify(RANGE_X)}`, 'locate', 'locate']);
  });

  it('a host\'s own port with no reveal step is read as it is', () => {
    const svg = element('<div id="chart"></div>');
    hit(() => svg);
    const own = { locate: () => ({ found: true as const, kind: 'box' as const, box: { left: 10, top: 20, width: 80, height: 60 } }), attach: () => () => undefined };
    expect(whereOnPage()(chart(RANGE_X, 'press', own), 'first')).toMatchObject({ found: true });
  });

  it('a value\'s position: a box of no size, the gesture at the point, whatever the gesture', () => {
    const svg = element('<div id="chart"></div>');
    hit(() => svg);
    const port = answering(() => ({ found: true, kind: 'position', point: { x: 50, y: 70 } }));
    for (const gesture of ['press', 'drag', 'point'] as const) {
      expect(whereOnPage()(chart({ kind: 'value', channel: 'x', value: 3 }, gesture, port), 'first')).toEqual({ found: true, box: { left: 50, top: 70, width: 0, height: 0 }, from: { x: 50, y: 70 }, to: { x: 50, y: 70 } });
    }
  });

  it.each([
    ['a box, pressed: its middle', RANGE_X, 'press', { x: 50, y: 50 }, { x: 50, y: 50 }],
    ['a box, pointed at: its middle', RANGE_X, 'point', { x: 50, y: 50 }, { x: 50, y: 50 }],
    ['a drag along x: left to right at mid height', RANGE_X, 'drag', { x: 10, y: 50 }, { x: 90, y: 50 }],
    ['a drag up y: the floor to the top at mid width', RANGE_Y, 'drag', { x: 50, y: 80 }, { x: 50, y: 20 }],
    ['a drag across a box: corner to corner', { kind: 'box', x: [1, 2], y: [1, 2] }, 'drag', { x: 10, y: 20 }, { x: 90, y: 80 }],
    ['a drag across a mark: corner to corner', { kind: 'mark', mark: { by: 'row', id: 'r' } }, 'drag', { x: 10, y: 20 }, { x: 90, y: 80 }],
  ] as const)('%s', (_, question, gesture, from, to) => {
    const svg = element('<div id="chart"></div>');
    hit(() => svg);
    expect(whereOnPage()(chart(question as LocateQuestion, gesture), 'first')).toEqual({ found: true, box: { left: 10, top: 20, width: 80, height: 60 }, from, to });
  });

  it('a drag is seen only when both its ends are on the chart', () => {
    const svg = element('<div id="chart"><span id="mark"></span></div>');
    const over = element('<div id="over"></div>');
    const mark = svg.querySelector('#mark')!;
    // a mark inside the chart counts as the chart; something over the far end does not
    hit((x) => (x < 50 ? mark : over));
    expect(whereOnPage()(chart(RANGE_X, 'drag'), 'first')).toEqual({ found: false, status: 'not-seen', says: 'the x range 1 to 2 cannot be seen on screen, even brought into view: another element covers it.' });
    hit(() => mark);
    expect(whereOnPage()(chart(RANGE_X, 'drag'), 'again')).toMatchObject({ found: true });
  });
});

describe('a host call of the page that throws ends the act', () => {
  const error = new Error('the host could not answer');
  const throwingLocate = (): Placement => {
    element('<div id="chart"></div>');
    const port = locatePort();
    port.attach(() => {
      throw error;
    });
    return { target: { on: 'chart', locate: port, question: { kind: 'value', channel: 'x', value: 3 }, element: '#chart' }, gesture: 'press' };
  };
  const throwingScroll = (): Placement => {
    const b = element('<button id="b"></button>');
    b.scrollIntoView = () => {
      throw error;
    };
    hit(() => b);
    return control('#b');
  };

  it.each([
    ['the locate question', throwingLocate],
    ['the scroll into view', throwingScroll],
  ])('%s: play, wait and point reject with that very error; nothing lands, nothing stays drawn, nothing listens', async (_, placement) => {
    const stage = recordingStage();
    const pointer = createPointer({ stage, where: whereOnPage(document), frames: null });
    const stop = countingSignal();
    let lands = 0;
    await expect(pointer.play(placement(), () => void (lands += 1), { signal: stop.signal })).rejects.toBe(error);
    expect(lands).toBe(0);
    expect(stop.listening()).toBe(0);
    expect(stage.empty()).toBe(true);
    document.body.innerHTML = '';
    await expect(pointer.wait(placement(), 'wait')).rejects.toBe(error);
    expect(stage.empty()).toBe(true);
    document.body.innerHTML = '';
    expect(() => pointer.point(placement(), 'look')).toThrow(error);
    expect(stage.empty()).toBe(true);
    // a clear and a dispose after it are harmless
    pointer.clear();
    pointer.dispose();
    pointer.dispose();
    expect(stage.empty()).toBe(true);
  });
});
